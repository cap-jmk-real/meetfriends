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
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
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
[out:json][timeout:25];
(
  ${union}
);
out center tags;
`.trim();
}

async function postOverpass(
  query: string,
): Promise<{ elements?: OverpassElement[] }> {
  const endpoints = overpassEndpoints();
  let lastError = "Overpass failed";

  for (const endpoint of endpoints) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 35_000);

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
          await sleep(750 * (attempt + 1));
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
        await sleep(750 * (attempt + 1));
      } finally {
        clearTimeout(timer);
      }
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

  // One smaller query per category — faster and less likely to 504 than one big union.
  const batches = await Promise.all(
    ids.map(async (categoryId) => {
      const query = buildQuery(bbox, [categoryId]);
      if (!query) return [];
      const data = await postOverpass(query);
      return parseVenueElements(data.elements, [categoryId]);
    }),
  );

  const venues: Venue[] = [];
  const seen = new Set<string>();
  for (const batch of batches) {
    for (const venue of batch) {
      if (seen.has(venue.id)) continue;
      seen.add(venue.id);
      venues.push(venue);
    }
  }

  return venues;
}
