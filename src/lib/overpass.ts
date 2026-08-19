import { categoryById } from "./categories";
import type { BBox } from "./berlin";
import { readResponseJson } from "./httpJson";
import type { Venue } from "./types";

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

const DEFAULT_OVERPASS_ENDPOINTS = [
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

const USER_AGENT =
  "MeetFriends/1.0 (personal; github.com/cap-jmk-real/meetfriends)";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function overpassEndpoints(): string[] {
  const primary = process.env.OVERPASS_URL?.trim();
  if (!primary) return [...DEFAULT_OVERPASS_ENDPOINTS];
  return [
    primary,
    ...DEFAULT_OVERPASS_ENDPOINTS.filter((url) => url !== primary),
  ];
}

function categoryIdForTags(tags: Record<string, string>): string | null {
  if (tags.amenity === "cafe") return "cafe";
  if (tags.leisure === "park") return "park";
  if (tags.amenity === "bar" || tags.amenity === "pub") return "bar";
  if (tags.amenity === "restaurant") return "restaurant";
  if (
    tags.tourism === "museum" ||
    tags.tourism === "gallery" ||
    tags.tourism === "attraction" ||
    tags.place === "square"
  ) {
    return "cultural";
  }
  return null;
}

export function addressFromTags(tags: Record<string, string>): string | undefined {
  const street = tags["addr:street"]?.trim();
  const number = tags["addr:housenumber"]?.trim();
  const postcode = tags["addr:postcode"]?.trim();
  const city = tags["addr:city"]?.trim();

  const line1 =
    street && number
      ? `${street} ${number}`
      : street
        ? street
        : number;
  const line2 = [postcode, city].filter(Boolean).join(" ");

  const parts = [line1, line2].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

function buildQuery(bbox: BBox, categoryIds: string[]): string | null {
  const filters: string[] = [];
  for (const id of categoryIds) {
    const cat = categoryById(id);
    if (!cat) continue;
    filters.push(...cat.overpassFilters);
  }
  if (filters.length === 0) return null;

  const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  const union = filters.map((f) => `${f}(${bboxStr});`).join("\n  ");

  return `
[out:json][timeout:15];
(
  ${union}
);
out center tags;
`.trim();
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => run()),
  );
  return results;
}

async function postOverpass(
  query: string,
): Promise<{ elements?: OverpassElement[] }> {
  const endpoints = overpassEndpoints();
  let lastError = "Overpass failed";

  for (const endpoint of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": USER_AGENT,
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });

      if (res.ok) {
        return await readResponseJson<{ elements?: OverpassElement[] }>(res);
      }

      lastError = `Overpass failed (${res.status})`;
      if (res.status === 429 || res.status >= 500) {
        await sleep(400);
        continue;
      }
      break;
    } catch (err) {
      lastError =
        err instanceof Error && err.name === "AbortError"
          ? "Overpass timed out"
          : err instanceof Error
            ? err.message
            : "Overpass failed";
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(lastError);
}

function parseVenueElements(
  elements: OverpassElement[] | undefined,
  categoryIds: string[],
): Venue[] {
  const venues: Venue[] = [];
  const seen = new Set<string>();

  for (const el of elements ?? []) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat == null || lng == null) continue;
    const tags = el.tags ?? {};
    const categoryId = categoryIdForTags(tags);
    if (!categoryId || !categoryIds.includes(categoryId)) continue;
    const name = tags.name?.trim();
    if (!name) continue;
    const id = `${el.type}/${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    venues.push({
      id,
      name,
      lat,
      lng,
      categoryId,
      openingHours: tags.opening_hours,
      address: addressFromTags(tags),
    });
  }

  return venues;
}

export async function fetchVenues(
  bbox: BBox,
  categoryIds: string[],
): Promise<Venue[]> {
  const ids = [...new Set(categoryIds)];
  if (ids.length === 0) return [];

  // Query categories with limited parallelism; keep going if one category times out.
  const batches = await mapPool(ids, 1, async (categoryId) => {
    const query = buildQuery(bbox, [categoryId]);
    if (!query) return [];
    try {
      const data = await postOverpass(query);
      return parseVenueElements(data.elements, [categoryId]);
    } catch {
      return [];
    }
  });

  const venues: Venue[] = [];
  const seen = new Set<string>();
  for (const batch of batches) {
    for (const venue of batch) {
      if (seen.has(venue.id)) continue;
      seen.add(venue.id);
      venues.push(venue);
    }
  }

  if (venues.length === 0) {
    throw new Error("Overpass timed out");
  }

  return venues;
}
