import { describe, expect, it } from "vitest";
import { clusterVenues, NOISE_CLUSTER_ID } from "./cluster";
import type { Venue } from "./types";

function venue(id: string, lat: number, lng: number): Venue {
  return { id, name: id, lat, lng, categoryId: "cafe" };
}

describe("clusterVenues", () => {
  it("groups nearby venues into separate neighborhood clusters", () => {
    const venues = [
      venue("a1", 52.52, 13.405),
      venue("a2", 52.521, 13.406),
      venue("a3", 52.519, 13.404),
      venue("b1", 52.55, 13.45),
      venue("b2", 52.551, 13.451),
      venue("b3", 52.549, 13.449),
      venue("noise", 52.65, 13.6),
    ];

    const { clusters, clusterOf } = clusterVenues(venues);

    expect(clusters.length).toBe(2);
    for (const id of ["a1", "a2", "a3"]) {
      expect(clusterOf.get(id)).toBe(clusters[0].id);
    }
    for (const id of ["b1", "b2", "b3"]) {
      expect(clusterOf.get(id)).toBe(clusters[1].id);
    }
    expect(clusterOf.get("noise")).toBe(NOISE_CLUSTER_ID);
  });

  it("treats a lone venue as noise", () => {
    const venues = [
      venue("p1", 52.52, 13.4),
      venue("p2", 52.521, 13.401),
      venue("solo", 52.62, 13.55),
    ];

    const { clusters, clusterOf } = clusterVenues(venues);

    expect(clusters.length).toBe(1);
    expect(clusterOf.get("p1")).toBe(clusters[0].id);
    expect(clusterOf.get("p2")).toBe(clusters[0].id);
    expect(clusterOf.get("solo")).toBe(NOISE_CLUSTER_ID);
  });

  it("expands through chains of nearby venues (BFS)", () => {
    const venues = [
      venue("p1", 52.52, 13.4),
      venue("p2", 52.5215, 13.4),
      venue("p3", 52.523, 13.4),
    ];

    const { clusters, clusterOf } = clusterVenues(venues, { epsMeters: 200 });

    expect(clusters.length).toBe(1);
    expect(clusterOf.get("p1")).toBe(clusters[0].id);
    expect(clusterOf.get("p3")).toBe(clusters[0].id);
  });

  it("returns empty for no venues", () => {
    const { clusters, clusterOf } = clusterVenues([]);
    expect(clusters).toEqual([]);
    expect(clusterOf.size).toBe(0);
  });
});
