import type { LatLng, TravelMode } from "./types";
import { readResponseJson } from "./httpJson";

const OSRM_BASE = process.env.OSRM_URL ?? "https://router.project-osrm.org";

type OsrmProfile = "walking" | "cycling" | "driving";

const PROFILE_BY_MODE: Partial<Record<TravelMode, OsrmProfile>> = {
  walk: "walking",
  bike: "cycling",
  car: "driving",
};

// The public OSRM demo server serves a single precomputed graph and returns
// identical durations for every profile. Derive a mode-specific duration from
// the road distance using an average speed per mode so the modes differ.
const SPEED_BY_MODE: Partial<Record<TravelMode, number>> = {
  walk: 1.4, // m/s (~5 km/h)
  bike: 4.5, // m/s (~16 km/h)
  car: 8.5, // m/s (~30 km/h in-city average)
};

export function isOsrmMode(mode: TravelMode): boolean {
  return mode === "walk" || mode === "bike" || mode === "car";
}

function decodePolyline(value: string): [number, number][] {
  let index = 0;
  let lat = 0;
  let lng = 0;
  const coords: [number, number][] = [];
  const length = value.length;

  while (index < length) {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = value.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < length);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    result = 0;
    shift = 0;
    do {
      byte = value.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < length);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    coords.push([lng / 1e5, lat / 1e5]);
  }

  return coords;
}

type OsrmRoute = {
  durationSeconds: number;
  distanceMeters: number;
  coordinates: [number, number][];
};

async function osrmRoute(
  from: LatLng,
  to: LatLng,
  profile: OsrmProfile,
  includeGeometry: boolean,
): Promise<OsrmRoute | null> {
  const url = `${OSRM_BASE}/route/v1/${profile}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=${includeGeometry ? "full" : "false"}`;

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "MeetFriends/1.0 (personal)" },
    });
    if (!res.ok) return null;

    const data = await readResponseJson<{
      code?: string;
      routes?: Array<{
        duration?: number;
        distance?: number;
        geometry?: string;
      }>;
    }>(res);

    if (data.code !== "Ok" || !data.routes?.length) return null;
    const route = data.routes[0];
    if (route == null || route.duration == null) return null;

    let coordinates: [number, number][] = [
      [from.lng, from.lat],
      [to.lng, to.lat],
    ];
    if (includeGeometry && route.geometry) {
      const decoded = decodePolyline(route.geometry);
      if (decoded.length >= 2) coordinates = decoded;
    }

    return {
      durationSeconds: Math.round(route.duration),
      distanceMeters: Math.round(route.distance ?? 0),
      coordinates,
    };
  } catch {
    return null;
  }
}

export async function osrmDuration(
  from: LatLng,
  to: LatLng,
  mode: "walk" | "bike" | "car",
): Promise<number | null> {
  const profile = PROFILE_BY_MODE[mode];
  const speed = SPEED_BY_MODE[mode];
  if (!profile || !speed) return null;
  const route = await osrmRoute(from, to, profile, false);
  if (!route) return null;
  return Math.max(60, Math.round(route.distanceMeters / speed));
}

export async function osrmWalkDuration(
  from: LatLng,
  to: LatLng,
): Promise<number | null> {
  return osrmDuration(from, to, "walk");
}

export async function osrmDirections(
  from: LatLng,
  to: LatLng,
  mode: "walk" | "bike" | "car",
): Promise<OsrmRoute | null> {
  const profile = PROFILE_BY_MODE[mode];
  const speed = SPEED_BY_MODE[mode];
  if (!profile || !speed) return null;
  const route = await osrmRoute(from, to, profile, true);
  if (!route) return null;
  route.durationSeconds = Math.max(60, Math.round(route.distanceMeters / speed));
  return route;
}

export { decodePolyline };
