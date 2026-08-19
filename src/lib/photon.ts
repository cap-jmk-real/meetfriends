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

type PhotonReverseProps = {
  name?: string;
  street?: string;
  housenumber?: string;
  suburb?: string;
  district?: string;
  city?: string;
  postcode?: string;
  state?: string;
};

const REVERSE_CACHE_TTL_MS = 10 * 60 * 1000;
const reverseCache = new Map<
  string,
  { props?: PhotonReverseProps; ts: number }
>();

function districtFrom(props: PhotonReverseProps): string | undefined {
  return props.district ?? props.suburb ?? props.city ?? props.postcode;
}

function addressFromReverseProps(
  props: PhotonReverseProps | undefined,
): string | undefined {
  if (!props) return undefined;
  const street = props.street?.trim();
  const number = props.housenumber?.trim();
  const postcode = props.postcode?.trim();
  const district = props.district?.trim() ?? props.suburb?.trim();
  const city = props.city?.trim();

  if (street) {
    const line1 = number ? `${street} ${number}` : street;
    const line2 = [postcode, city ?? district].filter(Boolean).join(" ");
    return [line1, line2].filter(Boolean).join(", ");
  }

  const parts = [district, city, postcode].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

async function fetchReverseFeature(
  lat: number,
  lng: number,
): Promise<PhotonReverseProps | undefined> {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const cached = reverseCache.get(key);
  if (cached && Date.now() - cached.ts < REVERSE_CACHE_TTL_MS) {
    return cached.props;
  }

  const url = new URL("https://photon.komoot.io/reverse");
  url.searchParams.set("lat", lat.toFixed(6));
  url.searchParams.set("lon", lng.toFixed(6));
  url.searchParams.set("lang", "en");
  url.searchParams.set("limit", "3");

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": "MeetFriends/1.0 (personal)" },
    next: { revalidate: 0 },
  });

  let props: PhotonReverseProps | undefined;
  if (res.ok) {
    const data = await readResponseJson<{
      features?: Array<{ properties?: PhotonReverseProps }>
    }>(res);
    const features = data.features ?? [];
    props =
      features.find((f) => f.properties?.street)?.properties ??
      features[0]?.properties;
  }

  reverseCache.set(key, { props, ts: Date.now() });
  return props;
}

export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<string | undefined> {
  const props = await fetchReverseFeature(lat, lng);
  return props ? districtFrom(props) : undefined;
}

export async function reverseGeocodeAddress(
  lat: number,
  lng: number,
): Promise<string | undefined> {
  const props = await fetchReverseFeature(lat, lng);
  return addressFromReverseProps(props);
}

async function reverseGeocodeMap<T>(
  points: Array<{ lat: number; lng: number }>,
  worker: (lat: number, lng: number) => Promise<T>,
  concurrency: number,
): Promise<(T | undefined)[]> {
  const results = new Array<T | undefined>(points.length);
  let next = 0;
  async function run() {
    while (next < points.length) {
      const i = next++;
      try {
        results[i] = await worker(points[i].lat, points[i].lng);
      } catch {
        results[i] = undefined;
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, points.length) }, () => run()),
  );
  return results;
}

export async function reverseGeocodeBatch(
  points: Array<{ lat: number; lng: number }>,
  concurrency = 4,
): Promise<(string | undefined)[]> {
  return reverseGeocodeMap(points, reverseGeocode, concurrency);
}

export async function reverseGeocodeAddressBatch(
  points: Array<{ lat: number; lng: number }>,
  concurrency = 4,
): Promise<(string | undefined)[]> {
  return reverseGeocodeMap(points, reverseGeocodeAddress, concurrency);
}
