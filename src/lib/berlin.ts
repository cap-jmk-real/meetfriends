/** Approximate Berlin city bounding box (WGS84). */
export const BERLIN_BBOX = {
  south: 52.338,
  west: 13.088,
  north: 52.675,
  east: 13.761,
} as const;

export function isInBerlin(lat: number, lng: number): boolean {
  return (
    lat >= BERLIN_BBOX.south &&
    lat <= BERLIN_BBOX.north &&
    lng >= BERLIN_BBOX.west &&
    lng <= BERLIN_BBOX.east
  );
}

export type BBox = {
  south: number;
  west: number;
  north: number;
  east: number;
};

/** Build a padded search region around people, clamped to Berlin. */
export function searchRegionFromPeople(
  points: { lat: number; lng: number }[],
  padDegrees = 0.02,
): BBox {
  if (points.length === 0) {
    return { ...BERLIN_BBOX };
  }

  let south = Math.min(...points.map((p) => p.lat));
  let north = Math.max(...points.map((p) => p.lat));
  let west = Math.min(...points.map((p) => p.lng));
  let east = Math.max(...points.map((p) => p.lng));

  const centerLat = (south + north) / 2;
  const centerLng = (west + east) / 2;

  // Expand toward center so tight pairs still get mid-city candidates
  const latSpan = Math.max(north - south, padDegrees * 2);
  const lngSpan = Math.max(east - west, padDegrees * 2);

  south = centerLat - latSpan / 2 - padDegrees;
  north = centerLat + latSpan / 2 + padDegrees;
  west = centerLng - lngSpan / 2 - padDegrees;
  east = centerLng + lngSpan / 2 + padDegrees;

  return {
    south: Math.max(south, BERLIN_BBOX.south),
    west: Math.max(west, BERLIN_BBOX.west),
    north: Math.min(north, BERLIN_BBOX.north),
    east: Math.min(east, BERLIN_BBOX.east),
  };
}

export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
