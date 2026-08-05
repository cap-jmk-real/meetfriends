import {
  haversineMeters,
  isInBerlin,
  searchRegionFromPeople,
} from "./berlin";
import { hoursStatus } from "./openingHours";
import { transitMatrix } from "./bvgTransit";
import { fetchVenues } from "./overpass";
import { rankCandidates, scoreCandidate } from "./scoring";
import type { RankedPlace, SearchInput, SearchResult, Venue } from "./types";

const CANDIDATE_CAP = 6;
const MAX_BVG_MATRIX_CELLS = 30;
const RESULT_LIMIT = 10;

function candidateCapForGroup(peopleCount: number): number {
  return Math.min(
    CANDIDATE_CAP,
    Math.max(6, Math.floor(MAX_BVG_MATRIX_CELLS / peopleCount)),
  );
}

function groupCenter(people: { lat: number; lng: number }[]) {
  return {
    lat: people.reduce((s, p) => s + p.lat, 0) / people.length,
    lng: people.reduce((s, p) => s + p.lng, 0) / people.length,
  };
}

function pickCandidates(
  venues: Venue[],
  center: { lat: number; lng: number },
  peopleCount: number,
) {
  return [...venues]
    .sort(
      (a, b) =>
        haversineMeters(center, a) - haversineMeters(center, b),
    )
    .slice(0, candidateCapForGroup(peopleCount));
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
  const venues = await fetchVenues(bbox, input.categoryIds);
  const center = groupCenter(input.people);

  let filteredClosed = 0;
  let usable = venues;

  if (meetAt && !input.ignoreHours) {
    const kept: Venue[] = [];
    for (const v of venues) {
      const status = hoursStatus(v.openingHours, meetAt);
      if (status === "closed") {
        filteredClosed += 1;
        continue;
      }
      kept.push(v);
    }
    usable = kept;
  }

  const candidates = pickCandidates(usable, center, input.people.length);
  if (candidates.length === 0) {
    return {
      places: [],
      meta: {
        candidateCount: 0,
        filteredClosed,
        meetAtApplied: Boolean(meetAt && !input.ignoreHours),
      },
    };
  }

  const origins = input.people.map((p) => ({ lat: p.lat, lng: p.lng }));
  const destinations = candidates.map((c) => ({ lat: c.lat, lng: c.lng }));
  const matrix = await transitMatrix(origins, destinations, meetAt);

  const scored: RankedPlace[] = [];

  for (let ci = 0; ci < candidates.length; ci++) {
    const times: number[] = [];
    let complete = true;
    for (let oi = 0; oi < origins.length; oi++) {
      const t = matrix[oi][ci];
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
    };

    if (meetAt && !input.ignoreHours) {
      place.hoursStatus = hoursStatus(venue.openingHours, meetAt);
    }

    scored.push(place);
  }

  // Single person: already ordered by travel time via ranking (max == only time)
  const places = rankCandidates(scored).slice(0, RESULT_LIMIT);

  return {
    places,
    meta: {
      candidateCount: candidates.length,
      filteredClosed,
      meetAtApplied: Boolean(meetAt && !input.ignoreHours),
    },
  };
}
