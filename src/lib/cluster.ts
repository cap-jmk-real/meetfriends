import { haversineMeters } from "./berlin";
import type { LatLng, Venue } from "./types";

export type Cluster = {
  id: string;
  centroid: LatLng;
  count: number;
  name: string;
  members: Venue[];
};

export interface ClusterResult {
  clusters: Cluster[];
  clusterOf: Map<string, string>;
}

const DEFAULT_EPS_METERS = 1400;
const DEFAULT_MIN_PTS = 2;
export const NOISE_CLUSTER_ID = "noise";
export const ALL_CLUSTER_ID = "all";

function centroidOf(points: { lat: number; lng: number }[]): LatLng {
  const n = points.length;
  let lat = 0;
  let lng = 0;
  for (const p of points) {
    lat += p.lat;
    lng += p.lng;
  }
  return { lat: lat / n, lng: lng / n };
}

export function clusterVenues(
  venues: Venue[],
  opts?: { epsMeters?: number; minPts?: number },
): ClusterResult {
  const eps = opts?.epsMeters ?? DEFAULT_EPS_METERS;
  const minPts = opts?.minPts ?? DEFAULT_MIN_PTS;

  const clusters: Cluster[] = [];
  const clusterOf = new Map<string, string>();
  const unassigned = new Set(venues.map((v) => v.id));

  if (venues.length === 0) {
    return { clusters, clusterOf };
  }

  const nearCache = new Map<string, Venue[]>();
  const nearOf = (v: Venue): Venue[] => {
    const cached = nearCache.get(v.id);
    if (cached) return cached;
    const near = venues.filter((x) => haversineMeters(v, x) <= eps);
    nearCache.set(v.id, near);
    return near;
  };

  for (const seed of venues) {
    if (!unassigned.has(seed.id)) continue;

    const seedNear = nearOf(seed);
    if (seedNear.length < minPts) continue;

    const members = new Map<string, Venue>();
    const queue: Venue[] = [];

    const add = (v: Venue) => {
      if (members.has(v.id)) return;
      members.set(v.id, v);
      queue.push(v);
    };
    add(seed);

    let cursor = 0;
    while (cursor < queue.length) {
      const current = queue[cursor++];
      for (const v of nearOf(current)) {
        if (members.has(v.id) || !unassigned.has(v.id)) continue;
        add(v);
      }
    }

    for (const id of members.keys()) unassigned.delete(id);

    const memberList = [...members.values()];
    const center = centroidOf(memberList);
    const clusterId = `cluster_${clusters.length + 1}`;
    clusters.push({
      id: clusterId,
      centroid: center,
      count: memberList.length,
      name: `Cluster ${clusters.length + 1}`,
      members: memberList,
    });
    for (const id of members.keys()) clusterOf.set(id, clusterId);
  }

  for (const venue of venues) {
    if (!clusterOf.has(venue.id)) {
      clusterOf.set(venue.id, NOISE_CLUSTER_ID);
    }
  }

  return { clusters, clusterOf };
}
