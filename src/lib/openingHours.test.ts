import { describe, expect, it } from "vitest";
import { hoursStatus } from "./openingHours";

describe("hoursStatus", () => {
  it("returns unknown when missing", () => {
    expect(hoursStatus(undefined, new Date("2026-08-04T12:00:00+02:00"))).toBe(
      "unknown",
    );
    expect(hoursStatus("  ", new Date("2026-08-04T12:00:00+02:00"))).toBe(
      "unknown",
    );
  });

  it("detects open and closed from OSM rules", () => {
    const rule = "Mo-Su 09:00-18:00";
    expect(hoursStatus(rule, new Date("2026-08-04T12:00:00+02:00"))).toBe(
      "open",
    );
    expect(hoursStatus(rule, new Date("2026-08-04T20:00:00+02:00"))).toBe(
      "closed",
    );
  });

  it("returns unknown for invalid rules", () => {
    expect(
      hoursStatus("not a real rule !!!", new Date("2026-08-04T12:00:00+02:00")),
    ).toBe("unknown");
  });
});
