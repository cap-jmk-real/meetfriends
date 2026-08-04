import { describe, expect, it } from "vitest";
import { isInBerlin, searchRegionFromPeople, BERLIN_BBOX } from "./berlin";

describe("isInBerlin", () => {
  it("accepts Alexanderplatz", () => {
    expect(isInBerlin(52.5219, 13.4132)).toBe(true);
  });

  it("rejects Munich", () => {
    expect(isInBerlin(48.137, 11.575)).toBe(false);
  });
});

describe("searchRegionFromPeople", () => {
  it("pads and clamps to Berlin", () => {
    const region = searchRegionFromPeople([
      { lat: 52.52, lng: 13.4 },
      { lat: 52.53, lng: 13.42 },
    ]);
    expect(region.south).toBeGreaterThanOrEqual(BERLIN_BBOX.south);
    expect(region.north).toBeLessThanOrEqual(BERLIN_BBOX.north);
    expect(region.west).toBeGreaterThanOrEqual(BERLIN_BBOX.west);
    expect(region.east).toBeLessThanOrEqual(BERLIN_BBOX.east);
    expect(region.south).toBeLessThan(region.north);
  });
});
