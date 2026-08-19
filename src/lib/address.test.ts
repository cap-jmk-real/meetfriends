import { describe, expect, it } from "vitest";
import {
  ensureFullBerlinAddress,
  isCompleteBerlinAddress,
} from "./address";

describe("isCompleteBerlinAddress", () => {
  it("accepts street + postcode + city", () => {
    expect(isCompleteBerlinAddress("Musterstraße 12, 10405 Berlin")).toBe(true);
  });

  it("rejects missing postcode or city", () => {
    expect(isCompleteBerlinAddress("Musterstraße 12")).toBe(false);
    expect(isCompleteBerlinAddress("Musterstraße 12, 10405")).toBe(false);
    expect(isCompleteBerlinAddress(undefined)).toBe(false);
  });
});

describe("ensureFullBerlinAddress", () => {
  it("appends reverse-geocoded postcode + Berlin to a bare street", () => {
    expect(
      ensureFullBerlinAddress("Christburger Straße 13", "10405"),
    ).toBe("Christburger Straße 13, 10405 Berlin");
  });

  it("appends Berlin to a postcode-only address", () => {
    expect(ensureFullBerlinAddress("Musterstraße 12, 10115")).toBe(
      "Musterstraße 12, 10115 Berlin",
    );
  });

  it("leaves a complete address untouched", () => {
    expect(
      ensureFullBerlinAddress("Greifswalder Straße 198, 10405 Berlin"),
    ).toBe("Greifswalder Straße 198, 10405 Berlin");
  });

  it("falls back to just Berlin when no postcode is known", () => {
    expect(ensureFullBerlinAddress("Musterstraße 12")).toBe(
      "Musterstraße 12, Berlin",
    );
  });

  it("requires a street segment before appending Berlin", () => {
    expect(ensureFullBerlinAddress("Berlin")).toBe("Berlin");
  });
});