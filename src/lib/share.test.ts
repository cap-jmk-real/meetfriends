import { describe, expect, it } from "vitest";
import { decodeState, encodeState, stateToUrl } from "./share";
import type { ShareMeetupState } from "./types";

const sample: ShareMeetupState = {
  people: [
    { name: "Alice", lat: 52.52, lng: 13.405 },
    { lat: 52.53, lng: 13.41 },
  ],
  categories: ["cafe", "park"],
  meetAt: "2026-08-04T18:00",
};

describe("share encoding", () => {
  it("round-trips a meetup state", () => {
    const token = encodeState(sample);
    expect(token).not.toContain("+");
    expect(token).not.toContain("/");
    expect(token).not.toContain("=");

    const decoded = decodeState(token);
    expect(decoded).toEqual(sample);
  });

  it("builds a shareable url path", () => {
    const url = stateToUrl(sample);
    expect(url.startsWith("/?s=")).toBe(true);
    const token = new URLSearchParams(url.split("?")[1]).get("s") ?? "";
    expect(decodeState(token)).toEqual(sample);
  });

  it("rejects garbage tokens", () => {
    expect(decodeState("!!!not-base64!!!")).toBeNull();
    expect(decodeState("{}")).toBeNull();
    expect(decodeState("")).toBeNull();
  });

  it("drops invalid people entries", () => {
    const token = encodeState(
      JSON.parse(
        JSON.stringify({
          people: [
            { name: "A", lat: 52.5, lng: 13.4 },
            { name: "Bad", lat: "x", lng: 13.4 },
            { name: "Bad2", lat: 52.5, lng: NaN },
          ],
          categories: ["cafe"],
          meetAt: "",
        }),
      ),
    );
    const decoded = decodeState(token);
    expect(decoded?.people.length).toBe(1);
  });
});
