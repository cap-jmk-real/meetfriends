import { haversineMeters } from "./berlin";
import type { JourneyTimeOptions, LatLng, RouteLeg, RouteSegment } from "./types";
import { readResponseJson } from "./httpJson";

const BVG_BASE = process.env.BVG_API_BASE ?? "https://v6.bvg.transport.rest";
const WALK_SPEED_MPS = 1.4;

type BvgLeg = {
  walking?: boolean;
  departure?: string;
  arrival?: string;
  distance?: number;
  line?: { name?: string };
  polyline?: {
    type?: string;
    features?: {
      geometry?: {
        type?: string;
        coordinates?: number[] | number[][];
      };
    }[];
  };
};

type BvgJourney = {
  legs?: BvgLeg[];
};

type BvgJourneysResponse = {
  journeys?: BvgJourney[];
  message?: string;
};

function locationParams(prefix: string, p: LatLng): string {
  const lat = p.lat.toFixed(6);
  const lng = p.lng.toFixed(6);
  return `${prefix}.latitude=${lat}&${prefix}.longitude=${lng}&${prefix}.address=Berlin`;
}

function parsedTime(value?: string): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function journeyDurationSeconds(journey: BvgJourney): number | null {
  const legs = journey.legs ?? [];
  if (legs.length === 0) return null;
  const dep = legs[0]?.departure;
  const arr = legs[legs.length - 1]?.arrival;
  const depMs = parsedTime(dep);
  const arrMs = parsedTime(arr);
  if (depMs == null || arrMs == null) return null;
  const ms = arrMs - depMs;
  if (!Number.isFinite(ms) || ms < 0) return null;
  return Math.round(ms / 1000);
}

function journeyDistanceMeters(journey: BvgJourney): number {
  return (journey.legs ?? []).reduce((sum, leg) => sum + (leg.distance ?? 0), 0);
}

export function journeySummary(journey: BvgJourney): string {
  const parts = (journey.legs ?? [])
    .map((leg) => (leg.walking ? null : leg.line?.name))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" → ") : "Walk / transit";
}

export function journeySegments(journey: BvgJourney): RouteSegment[] {
  const segments: RouteSegment[] = [];
  for (const leg of journey.legs ?? []) {
    const dep = parsedTime(leg.departure);
    const arr = parsedTime(leg.arrival);
    const duration =
      dep != null && arr != null ? Math.round((arr - dep) / 1000) : 0;
    segments.push({
      mode: leg.walking ? "walk" : "transit",
      line: leg.walking ? undefined : leg.line?.name,
      durationSeconds: Math.max(0, duration),
      distanceMeters: leg.distance ?? 0,
      departure: leg.departure,
      arrival: leg.arrival,
    });
  }
  return segments;
}

export function journeyWalkingSeconds(journey: BvgJourney): number {
  let total = 0;
  for (const leg of journey.legs ?? []) {
    if (leg.walking) {
      const dep = parsedTime(leg.departure);
      const arr = parsedTime(leg.arrival);
      if (dep != null && arr != null) total += Math.round((arr - dep) / 1000);
    }
  }
  return total;
}

export function journeyTransitSeconds(journey: BvgJourney): number {
  let total = 0;
  for (const leg of journey.legs ?? []) {
    if (!leg.walking) {
      const dep = parsedTime(leg.departure);
      const arr = parsedTime(leg.arrival);
      if (dep != null && arr != null) total += Math.round((arr - dep) / 1000);
    }
  }
  return total;
}

function journeyLineString(journey: BvgJourney): [number, number][] {
  const coords: [number, number][] = [];
  for (const leg of journey.legs ?? []) {
    for (const feature of leg.polyline?.features ?? []) {
      const g = feature.geometry;
      if (!g?.coordinates) continue;
      if (g.type === "Point" && Array.isArray(g.coordinates) && g.coordinates.length >= 2) {
        const [lng, lat] = g.coordinates as number[];
        coords.push([lng, lat]);
      } else if (g.type === "LineString" && Array.isArray(g.coordinates)) {
        for (const c of g.coordinates as number[][]) {
          if (c.length >= 2) coords.push([c[0], c[1]]);
        }
      }
    }
  }
  return coords;
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  }
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () =>
    run(),
  );
  await Promise.all(runners);
  return results;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchBestJourney(
  from: LatLng,
  to: LatLng,
  opts?: JourneyTimeOptions,
  withPolylines = false,
): Promise<BvgJourney | null> {
  const url = new URL(`${BVG_BASE}/journeys`);
  const parts = [
    locationParams("from", from),
    locationParams("to", to),
    "results=1",
    "stopovers=false",
    "remarks=false",
    "pretty=false",
    "language=en",
  ];
  if (withPolylines) parts.push("polylines=true");

  if (opts?.arrivalTime && !Number.isNaN(opts.arrivalTime.getTime())) {
    parts.push(`arrival=${encodeURIComponent(opts.arrivalTime.toISOString())}`);
  } else if (opts?.departureTime && !Number.isNaN(opts.departureTime.getTime())) {
    parts.push(`departure=${encodeURIComponent(opts.departureTime.toISOString())}`);
  }
  url.search = parts.join("&");

  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "MeetFriends/1.0 (personal)" },
    });
    lastStatus = res.status;
    if (res.ok) {
      const data = await readResponseJson<BvgJourneysResponse>(res);
      if (data.message) return null;
      return data.journeys?.[0] ?? null;
    }
    if (res.status === 404 || res.status === 400) return null;
    if (res.status === 429 || res.status >= 500) {
      await sleep(500 * 2 ** attempt);
      continue;
    }
    throw new Error(`BVG journeys failed (${res.status})`);
  }

  throw new Error(`BVG journeys failed (${lastStatus || "unreachable"})`);
}

/**
 * Transit+walk travel times via free BVG HAFAS wrapper (no API key).
 * Rate limit ~100 req/min — keep concurrency modest.
 */
export async function transitMatrix(
  origins: LatLng[],
  destinations: LatLng[],
  opts?: JourneyTimeOptions,
): Promise<(number | null)[][]> {
  if (origins.length === 0 || destinations.length === 0) {
    return origins.map(() => destinations.map(() => null));
  }

  const matrix: (number | null)[][] = origins.map(() =>
    destinations.map(() => null),
  );

  type Job = { oi: number; di: number };
  const jobs: Job[] = [];
  for (let oi = 0; oi < origins.length; oi++) {
    for (let di = 0; di < destinations.length; di++) {
      jobs.push({ oi, di });
    }
  }

  await mapPool(jobs, 6, async ({ oi, di }) => {
    try {
      const journey = await fetchBestJourney(
        origins[oi],
        destinations[di],
        opts,
        false,
      );
      matrix[oi][di] = journey ? journeyDurationSeconds(journey) : null;
    } catch {
      matrix[oi][di] = null;
    }
  });

  return matrix;
}

export async function transitDirections(
  origin: LatLng,
  destination: LatLng,
  personId: string,
  opts?: JourneyTimeOptions,
): Promise<RouteLeg | null> {
  const journey = await fetchBestJourney(
    origin,
    destination,
    opts,
    true,
  );
  if (!journey) return null;

  const durationSeconds = journeyDurationSeconds(journey);
  if (durationSeconds == null) return null;

  let coordinates = journeyLineString(journey);
  if (coordinates.length < 2) {
    coordinates = [
      [origin.lng, origin.lat],
      [destination.lng, destination.lat],
    ];
  }

  const segments = journeySegments(journey);
  const walkingSeconds = journeyWalkingSeconds(journey);
  const transitSeconds = journeyTransitSeconds(journey);
  const walkOnlySeconds = Math.round(haversineMeters(origin, destination) / WALK_SPEED_MPS);

  const arrivalTime = opts?.arrivalTime;
  let transitLeaveBy: string | undefined;
  let walkLeaveBy: string | undefined;
  if (arrivalTime && !Number.isNaN(arrivalTime.getTime())) {
    const firstDeparture = segments[0]?.departure;
    transitLeaveBy =
      firstDeparture ??
      new Date(arrivalTime.getTime() - durationSeconds * 1000).toISOString();
    walkLeaveBy = new Date(
      arrivalTime.getTime() - walkOnlySeconds * 1000,
    ).toISOString();
  }

  return {
    personId,
    durationSeconds,
    distanceMeters: journeyDistanceMeters(journey),
    geometry: {
      type: "LineString",
      coordinates,
    },
    summary: journeySummary(journey),
    mode: "transit" as const,
    segments,
    walkingSeconds,
    transitSeconds,
    walkOnlySeconds,
    transitLeaveBy,
    walkLeaveBy,
  };
}
