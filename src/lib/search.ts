import {
  haversineMeters,
  isInBerlin,
  searchRegionFromPeople,
} from "./berlin";
import { hoursStatus } from "./openingHours";
import { travelMatrixForMode } from "./routing";
import { fetchVenues } from "./overpass";
import { reverseGeocodeAddressBatch, reverseGeocodeBatch } from "./photon";
import {
  ensureFullBerlinAddress,
  isCompleteBerlinAddress,
} from "./address";
import {
  ALL_CLUSTER_ID,
  clusterVenues,
  NOISE_CLUSTER_ID,
} from "./cluster";
import { rankCandidates, scoreCandidate } from "./scoring";
import type {
  Cluster,
  JourneyTimeOptions,
  RankedPlace,
  SearchInput,
  SearchResult,
  TravelMode,
  Venue,
} from "./types";

const RESULT_LIMIT = 10;
const CACHE_TTL_MS = 120_000;
const CLUSTER_EPS_METERS = 1400;
const ALL_MODES: TravelMode[] = ["transit", "walk", "bike", "car"];

type CachedVenues = {
  usable: Venue[];
  clusters: Cluster[];
  clusterOf: Map<string, string>;
  filteredClosed: number;
  ts: number;
};

type Scale = {
  cap: number;
  poolFactor: number;
  matrixCells: number;
  maxMore: number;
};

// Progressive "load more" tiers: each step evaluates more candidates and
// relaxes the near-the-center bias so farther results can appear.
export const MORE_TIERS: Scale[] = [
  { cap: 4, poolFactor: 3, matrixCells: 12, maxMore: 1 },
  { cap: 6, poolFactor: 4, matrixCells: 18, maxMore: 2 },
  { cap: 9, poolFactor: 5, matrixCells: 24, maxMore: 3 },
  { cap: 12, poolFactor: 6, matrixCells: 30, maxMore: 3 },
];

export function scaleForMore(more: number): Scale {
  const tier = Math.max(0, Math.min(more, MORE_TIERS.length - 1));
  return MORE_TIERS[tier];
}

const cache = new Map<string, CachedVenues>();

export function candidateCapForGroup(peopleCount: number, scale: Scale): number {
  return Math.min(
    scale.cap,
    Math.max(2, Math.floor(scale.matrixCells / peopleCount)),
  );
}

export function groupCenter(people: { lat: number; lng: number }[]) {
  return {
    lat: people.reduce((s, p) => s + p.lat, 0) / people.length,
    lng: people.reduce((s, p) => s + p.lng, 0) / people.length,
  };
}

export function pickCandidates(
  venues: Venue[],
  people: { lat: number; lng: number }[],
  center: { lat: number; lng: number },
  scale: Scale,
) {
  const cap = candidateCapForGroup(people.length, scale);
  const poolSize = Math.min(venues.length, cap * scale.poolFactor);

  const pool = [...venues]
    .sort(
      (a, b) =>
        haversineMeters(center, a) - haversineMeters(center, b),
    )
    .slice(0, poolSize);

  const ranked = pool.map((venue) => {
    const distances = people.map((p) => haversineMeters(p, venue));
    const maxMeters = Math.max(...distances);
    const avgMeters =
      distances.reduce((sum, d) => sum + d, 0) / distances.length;
    return { venue, maxMeters, avgMeters };
  });

  ranked.sort(
    (a, b) => a.maxMeters - b.maxMeters || a.avgMeters - b.avgMeters,
  );

  return ranked.slice(0, cap).map((entry) => entry.venue);
}

function cacheKey(input: SearchInput): string {
  const people = (input.people ?? [])
    .map((p) => [p.lat, p.lng].join(","))
    .join("|");
  return [
    people,
    input.categoryIds.join(","),
    input.meetAt ?? "",
    input.ignoreHours ? "1" : "0",
  ].join("::");
}

async function buildClusteredVenues(
  input: SearchInput,
  bbox: { south: number; west: number; north: number; east: number },
): Promise<CachedVenues> {
  const venues = await fetchVenues(bbox, input.categoryIds);
  const meetAt = input.meetAt ? new Date(input.meetAt) : undefined;
  const ignoreHours = Boolean(input.ignoreHours);

  let filteredClosed = 0;
  const usable: Venue[] = [];
  if (meetAt && !ignoreHours && !Number.isNaN(meetAt.getTime())) {
    for (const v of venues) {
      if (hoursStatus(v.openingHours, meetAt) === "closed") {
        filteredClosed += 1;
        continue;
      }
      usable.push(v);
    }
  } else {
    usable.push(...venues);
  }

  const { clusters: rawClusters, clusterOf } = clusterVenues(usable, {
    epsMeters: CLUSTER_EPS_METERS,
  });

  const names = await reverseGeocodeBatch(
    rawClusters.map((c) => c.centroid),
  );

  const clusters: Cluster[] = rawClusters.map((c, i) => ({
    id: c.id,
    centroid: c.centroid,
    count: c.count,
    name: names[i] ?? c.name,
  }));

  return { usable, clusters, clusterOf, filteredClosed, ts: Date.now() };
}

async function getClusteredVenues(
  input: SearchInput,
  bbox: { south: number; west: number; north: number; east: number },
): Promise<CachedVenues> {
  const key = cacheKey(input);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached;
  }

  const fresh = await buildClusteredVenues(input, bbox);
  cache.set(key, fresh);
  return fresh;
}

export async function runMeetupSearch(
  input: SearchInput,
): Promise<SearchResult> {
  if (input.people.length === 0) {
    throw new Error("Add at least one person");
  }
  if (input.categoryIds.length === 0) {
    throw new Error("Select at least one category");
  }

  for (const person of input.people) {
    if (!isInBerlin(person.lat, person.lng)) {
      throw new Error(
        `${person.name?.trim() || "A person"} is outside Berlin`,
      );
    }
  }

  const meetAt = input.meetAt ? new Date(input.meetAt) : undefined;
  if (meetAt && Number.isNaN(meetAt.getTime())) {
    throw new Error("Invalid meet time");
  }

  const bbox = searchRegionFromPeople(input.people);
  const { usable, clusters, clusterOf, filteredClosed } =
    await getClusteredVenues(input, bbox);

  const scale = scaleForMore(input.more ?? 0);

  const activeCluster =
    input.clusterId && input.clusterId !== ALL_CLUSTER_ID
      ? input.clusterId
      : undefined;

  const pool =
    activeCluster !== undefined
      ? usable.filter((v) => clusterOf.get(v.id) === activeCluster)
      : usable;

  const candidates = pickCandidates(
    pool,
    input.people,
    groupCenter(input.people),
    scale,
  );

  if (candidates.length === 0) {
    return {
      places: [],
      clusters,
      meta: {
        candidateCount: 0,
        filteredClosed,
        meetAtApplied: Boolean(meetAt && !input.ignoreHours),
        canLoadMore: true,
      },
    };
  }

  const origins = input.people.map((p) => ({ lat: p.lat, lng: p.lng }));
  const destinations = candidates.map((c) => ({ lat: c.lat, lng: c.lng }));

  const timeOpts: JourneyTimeOptions | undefined = meetAt
    ? { arrivalTime: meetAt }
    : undefined;

  const primaryMode: TravelMode = input.travelMode ?? "transit";

  const modeMatrices = new Map<TravelMode, (number | null)[][]>();
  for (const mode of ALL_MODES) {
    if (mode === primaryMode) continue;
    const m = await travelMatrixForMode(mode, origins, destinations, timeOpts);
    modeMatrices.set(mode, m);
  }

  const primaryMatrix = await travelMatrixForMode(
    primaryMode,
    origins,
    destinations,
    timeOpts,
  );

  const scored: RankedPlace[] = [];

  for (let ci = 0; ci < candidates.length; ci++) {
    const times: number[] = [];
    let complete = true;
    for (let oi = 0; oi < origins.length; oi++) {
      const t = primaryMatrix[oi][ci];
      if (t == null) {
        complete = false;
        break;
      }
      times.push(t);
    }
    if (!complete || times.length === 0) continue;

    const venue = candidates[ci];
    const score = scoreCandidate(times);
    const place: RankedPlace = {
      id: venue.id,
      name: venue.name,
      lat: venue.lat,
      lng: venue.lng,
      categoryId: venue.categoryId,
      timesSeconds: times,
      maxSeconds: score.maxSeconds,
      avgSeconds: score.avgSeconds,
      address: venue.address,
    };

    const timesByMode: Partial<Record<TravelMode, number[]>> = {
      [primaryMode]: times,
    };
    for (const [mode, matrix] of modeMatrices) {
      const perPerson: number[] = [];
      let ok = true;
      for (let oi = 0; oi < origins.length; oi++) {
        const t = matrix[oi][ci];
        if (t == null) {
          ok = false;
          break;
        }
        perPerson.push(t);
      }
      if (ok) timesByMode[mode] = perPerson;
    }
    place.timesByMode = timesByMode;

    if (meetAt && !input.ignoreHours) {
      place.hoursStatus = hoursStatus(venue.openingHours, meetAt);
    }

    const cid = clusterOf.get(venue.id);
    if (cid && cid !== NOISE_CLUSTER_ID) {
      place.clusterId = cid;
    }
    scored.push(place);
  }

  const places = rankCandidates(scored).slice(0, RESULT_LIMIT);

  const incomplete = places.filter(
    (p) => !isCompleteBerlinAddress(p.address),
  );
  if (incomplete.length > 0) {
    const labels = await reverseGeocodeAddressBatch(
      incomplete.map((p) => ({ lat: p.lat, lng: p.lng })),
    );
    incomplete.forEach((p, i) => {
      const label = labels[i];
      if (!p.address) {
        if (!label) {
          p.address = p.name ? `${p.name}, Berlin` : undefined;
          return;
        }
        const parts = label
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        p.address =
          parts.length <= 1 ? `${p.name}, ${label}` : label;
        return;
      }
      const postcode = label?.match(/\b\d{5}\b/)?.[0];
      p.address = ensureFullBerlinAddress(p.address, postcode);
    });
  }

  return {
    places,
    clusters,
    meta: {
      candidateCount: candidates.length,
      filteredClosed,
      meetAtApplied: Boolean(meetAt && !input.ignoreHours),
      canLoadMore: (input.more ?? 0) < MORE_TIERS.length - 1,
    },
  };
}
