import { BERLIN_BBOX, isInBerlin } from "./berlin";
import { readResponseJson } from "./httpJson";
import type { GeocodeHit } from "./types";

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    district?: string;
    state?: string;
    country?: string;
  };
};

function labelFrom(props: PhotonFeature["properties"]): string {
  if (!props) return "Unknown place";
  const parts = [
    props.name,
    [props.street, props.housenumber].filter(Boolean).join(" "),
    props.district,
    props.city,
  ].filter(Boolean);
  return parts.join(", ") || "Unknown place";
}

export async function geocodeBerlin(query: string): Promise<GeocodeHit[]> {
  const q = query.trim();
  if (!q) return [];

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "en");
  // Bias to Berlin center
  url.searchParams.set("lat", "52.52");
  url.searchParams.set("lon", "13.405");
  url.searchParams.set(
    "bbox",
    `${BERLIN_BBOX.west},${BERLIN_BBOX.south},${BERLIN_BBOX.east},${BERLIN_BBOX.north}`,
  );

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": "MeetFriends/1.0 (personal)" },
    next: { revalidate: 0 },
  });

  if (!res.ok) {
    throw new Error(`Geocoding failed (${res.status})`);
  }

  const data = await readResponseJson<{ features?: PhotonFeature[] }>(res);
  const hits: GeocodeHit[] = [];

  for (const f of data.features ?? []) {
    const coords = f.geometry?.coordinates;
    if (!coords) continue;
    const [lng, lat] = coords;
    if (!isInBerlin(lat, lng)) continue;
    hits.push({ label: labelFrom(f.properties), lat, lng });
  }

  return hits;
}
