import { describe, expect, it } from "vitest";
import { addressFromTags } from "./overpass";

describe("addressFromTags", () => {
  it("builds a street address with house number", () => {
    expect(
      addressFromTags({
        "addr:street": "Musterstraße",
        "addr:housenumber": "12",
        "addr:postcode": "10115",
        "addr:city": "Berlin",
      }),
    ).toBe("Musterstraße 12, 10115 Berlin");
  });

  it("handles a missing house number", () => {
    expect(
      addressFromTags({ "addr:street": "Karl-Liebknecht-Straße" }),
    ).toBe("Karl-Liebknecht-Straße");
  });

  it("returns undefined when no address tags exist", () => {
    expect(addressFromTags({ name: "Volkspark" })).toBeUndefined();
  });

  it("ignores non-address tags", () => {
    expect(addressFromTags({ opening_hours: "Mo-Fr 09:00-18:00" })).toBeUndefined();
  });
});