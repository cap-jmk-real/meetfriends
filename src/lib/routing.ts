import { transitMatrix, transitDirections } from "./bvgTransit";
import { osrmDirections, osrmDuration } from "./osrm";
import type {
  JourneyTimeOptions,
  LatLng,
  RouteLeg,
  RouteSegment,
  TravelMode,
} from "./types";
import { haversineMeters } from "./berlin";

const WALK_SPEED_MPS = 1.4;

function timeOptsFor(meetAt?: string): JourneyTimeOptions | undefined {
  if (!meetAt) return undefined;
  const d = new Date(meetAt);
  return Number.isNaN(d.getTime()) ? undefined : { arrivalTime: d };
}

export async function travelTime(
  mode: TravelMode,
  origin: LatLng,
  destination: LatLng,
  opts?: JourneyTimeOptions,
): Promise<number | null> {
  if (mode === "transit") {
    const matrix = await transitMatrix([origin], [destination], opts);
    return matrix[0]?.[0] ?? null;
  }
  if (mode === "walk") {
    const osrm = await osrmDuration(origin, destination, "walk");
    if (osrm != null) return osrm;
    return Math.round(haversineMeters(origin, destination) / WALK_SPEED_MPS);
  }
  const profile: "bike" | "car" = mode === "bike" ? "bike" : "car";
  return osrmDuration(origin, destination, profile);
}

export async function travelMatrixForMode(
  mode: TravelMode,
  origins: LatLng[],
  destinations: LatLng[],
  opts?: JourneyTimeOptions,
): Promise<(number | null)[][]> {
  if (mode === "transit") {
    return transitMatrix(origins, destinations, opts);
  }
  if (mode === "walk") {
    return osrmMatrix(origins, destinations, "walk", opts);
  }
  if (mode === "bike") {
    return osrmMatrix(origins, destinations, "bike", opts);
  }
  return osrmMatrix(origins, destinations, "car", opts);
}

async function osrmMatrix(
  origins: LatLng[],
  destinations: LatLng[],
  mode: "walk" | "bike" | "car",
  opts?: JourneyTimeOptions,
): Promise<(number | null)[][]> {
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

  await mapPool(jobs, 4, async ({ oi, di }) => {
    matrix[oi][di] = await travelTime(mode, origins[oi], destinations[di], opts);
  });

  return matrix;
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

export async function travelDirectionsForMode(
  mode: TravelMode,
  origin: LatLng,
  destination: LatLng,
  personId: string,
  meetAt?: string,
): Promise<RouteLeg | null> {
  if (mode === "transit") {
    return transitDirections(origin, destination, personId, timeOptsFor(meetAt));
  }

  const dirMode: "walk" | "bike" | "car" =
    mode === "bike" ? "bike" : mode === "car" ? "car" : "walk";
  const route = await osrmDirections(origin, destination, dirMode);
  if (!route) return null;

  const arrival = meetAt ? new Date(meetAt) : undefined;
  let leaveBy: string | undefined;
  if (arrival && !Number.isNaN(arrival.getTime())) {
    leaveBy = new Date(
      arrival.getTime() - route.durationSeconds * 1000,
    ).toISOString();
  }

  const segment: RouteSegment = {
    mode,
    durationSeconds: route.durationSeconds,
    distanceMeters: route.distanceMeters,
  };

  return {
    personId,
    durationSeconds: route.durationSeconds,
    distanceMeters: route.distanceMeters,
    geometry: { type: "LineString", coordinates: route.coordinates },
    summary: modeLabel(mode) ?? mode,
    mode,
    segments: [segment],
    walkingSeconds: mode === "walk" ? route.durationSeconds : 0,
    transitSeconds: 0,
    walkOnlySeconds: Math.round(
      haversineMeters(origin, destination) / WALK_SPEED_MPS,
    ),
    transitLeaveBy: undefined,
    walkLeaveBy: mode === "walk" ? leaveBy : undefined,
    leaveBy,
  };
}

export function modeLabel(mode: TravelMode): string | undefined {
  switch (mode) {
    case "transit":
      return "Public transport";
    case "walk":
      return "Walk";
    case "bike":
      return "Bicycle";
    case "car":
      return "Car";
    default:
      return undefined;
  }
}
