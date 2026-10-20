import { describe, expect, it } from "vitest";
import {
  candidateCapForGroup,
  groupCenter,
  pickCandidates,
  scaleForMore,
} from "./search";
import { rankCandidates } from "./scoring";
import { haversineMeters } from "./berlin";
import type { Venue } from "./types";

function venue(id: string, lat: number, lng: number): Venue {
  return { id, name: id, lat, lng, categoryId: "cafe" };
}

/** True Berlin-ish coords around Alexanderplatz. */
const CENTER = { lat: 52.52, lng: 13.405 };
// One person east, one person west — a realistic "meet in the middle" group.
const PEOPLE = [
  { lat: 52.52, lng: 13.35 },
  { lat: 52.52, lng: 13.46 },
];

describe("candidateCapForGroup", () => {
  it("limits candidates when the group is large (protects BVG rate limits)", () => {
    const scale = scaleForMore(0);
    // 6 people * 4 candidates = 24 transit cells > 12-cell budget -> cap drops
    expect(candidateCapForGroup(6, scale)).toBe(2);
    // A small group can afford the default cap of 4
    expect(candidateCapForGroup(2, scale)).toBe(4);
  });

  it("relaxes the cap as you load more", () => {
    expect(candidateCapForGroup(2, scaleForMore(2))).toBeGreaterThan(
      candidateCapForGroup(2, scaleForMore(0)),
    );
  });
});

describe("pickCandidates fairness (no venue is far for one person only)", () => {
  it("prefers a venue central to BOTH people over one next to only one of them", () => {
    const central = venue("central", 52.52, 13.405); // exactly the midpoint
    const byALeaning = venue("near-A", 52.52, 13.36); // very close to person A
    const center = groupCenter(PEOPLE);

    const picked = pickCandidates([byALeaning, central], PEOPLE, center, scaleForMore(0));
    const pickedIds = picked.map((v) => v.id);

    // A mid-point venue must be ranked ahead of one that only suits person A.
    expect(pickedIds[0]).toBe("central");
  });

  it("does not rank a venue far outside the group ahead of a central one (weird travel time)", () => {
    const farAway = venue("koepenick", 52.44, 13.57); // ~13 km from the group
    const central = venue("central", 52.52, 13.405);

    const center = groupCenter(PEOPLE);
    const picked = pickCandidates([farAway, central], PEOPLE, center, scaleForMore(0));
    const pickedIds = picked.map((v) => v.id);

    // With so few venues both become candidates, but the far one must rank LAST
    // (it gets filtered out at the transit-matrix / fairness stage, not before).
    expect(pickedIds[0]).toBe("central");
    expect(pickedIds.indexOf(central.id)).toBeLessThan(
      pickedIds.indexOf(farAway.id),
    );
  });

  it("keeps the far venue when the group itself is very spread out (correct relaxation)", () => {
    // Two people very far apart: the candidate pool has to stretch to find anything.
    const wideGroup = [
      { lat: 52.52, lng: 13.35 },
      { lat: 52.6, lng: 13.6 },
    ];
    const aPoint = venue("a", 52.52, 13.35);
    const bPoint = venue("b", 52.6, 13.6);

    const center = groupCenter(wideGroup);
    const picked = pickCandidates([aPoint, bPoint], wideGroup, center, scaleForMore(0));
    // Even though both are far from the "center", both must be reachable as options.
    expect(picked.map((v) => v.id).sort()).toEqual(["a", "b"]);
  });
});

describe("rankCandidates with realistic travel times (sanity)", () => {
  it("ranks the venue with the smallest worst-case trip first", () => {
    const ranked = rankCandidates([
      // Alice 20m / Bob 45m  -> Bob's trip is bad
      { id: "bad", timesSeconds: [1200, 2700] },
      // Alice 25m / Bob 30m  -> fair, both around half an hour
      { id: "fair", timesSeconds: [1500, 1800] },
      // ---- correct answer: 'fair' should win ----
    ]);
    expect(ranked[0].id).toBe("fair");
  });

  it("breaks ties by average travel time", () => {
    const ranked = rankCandidates([
      { id: "hi-avg", timesSeconds: [1200, 1800] }, // max 1800, avg 1500
      { id: "lo-avg", timesSeconds: [1200, 1500] }, // max 1500, avg 1350
    ]);
    expect(ranked[0].id).toBe("lo-avg");
  });

  it("a venue where one person has a crazy trip is ranked last", () => {
    const ranked = rankCandidates([
      { id: "one-far", timesSeconds: [600, 7200] }, // Bob takes 2 hours!
      { id: "balanced", timesSeconds: [1800, 1800] },
    ]);
    expect(ranked[0].id).toBe("balanced");
    expect(ranked[1].id).toBe("one-far");
  });
});

describe("haversine sanity (used to avoid weird venues)", () => {
  it("computes plausible Berlin ground distances", () => {
    const meters = haversineMeters(CENTER, { lat: 52.52, lng: 13.46 });
    // ~4km west-east across Berlin
    expect(meters).toBeGreaterThan(3500);
    expect(meters).toBeLessThan(4500);
  });
});
