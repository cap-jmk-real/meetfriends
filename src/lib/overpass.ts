import { categoryById } from "./categories";
import type { BBox } from "./berlin";
import type { Venue } from "./types";

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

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

export async function fetchVenues(
  bbox: BBox,
  categoryIds: string[],
): Promise<Venue[]> {
  const filters: string[] = [];
  for (const id of categoryIds) {
    const cat = categoryById(id);
    if (!cat) continue;
    filters.push(...cat.overpassFilters);
  }
  if (filters.length === 0) return [];

  const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  const union = filters
    .map((f) => `${f}(${bboxStr});`)
    .join("\n  ");

  const query = `
[out:json][timeout:25];
(
  ${union}
);
out center tags;
`.trim();

  const endpoint =
    process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "MeetFriends/1.0 (personal)",
    },
    body: `data=${encodeURIComponent(query)}`,
  });

  if (!res.ok) {
    throw new Error(`Overpass failed (${res.status})`);
  }

  const data = (await res.json()) as { elements?: OverpassElement[] };
  const venues: Venue[] = [];
  const seen = new Set<string>();

  for (const el of data.elements ?? []) {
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
