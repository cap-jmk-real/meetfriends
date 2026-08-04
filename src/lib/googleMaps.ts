import type { LatLng, RouteLeg } from "./types";

function apiKey(): string {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) {
    throw new Error("GOOGLE_MAPS_API_KEY is not set");
  }
  return key;
}

function toLatLngParam(p: LatLng): string {
  return `${p.lat},${p.lng}`;
}

/**
 * Google Distance Matrix transit: 1 origin × up to 25 destinations per request.
 * Returns duration seconds or null when an element has no result.
 */
export async function transitMatrix(
  origins: LatLng[],
  destinations: LatLng[],
  departureTime?: Date,
): Promise<(number | null)[][]> {
  if (origins.length === 0 || destinations.length === 0) {
    return origins.map(() => destinations.map(() => null));
  }

  const matrix: (number | null)[][] = origins.map(() =>
    destinations.map(() => null),
  );

  const dep =
    departureTime && departureTime.getTime() > Date.now()
      ? Math.floor(departureTime.getTime() / 1000)
      : "now";

  for (let oi = 0; oi < origins.length; oi++) {
    for (let start = 0; start < destinations.length; start += 25) {
      const chunk = destinations.slice(start, start + 25);
      const url = new URL(
        "https://maps.googleapis.com/maps/api/distancematrix/json",
      );
      url.searchParams.set("origins", toLatLngParam(origins[oi]));
      url.searchParams.set(
        "destinations",
        chunk.map(toLatLngParam).join("|"),
      );
      url.searchParams.set("mode", "transit");
      url.searchParams.set("departure_time", String(dep));
      url.searchParams.set("key", apiKey());

      const res = await fetch(url.toString());
      if (!res.ok) {
        throw new Error(`Distance Matrix failed (${res.status})`);
      }
      const data = (await res.json()) as {
        status: string;
        error_message?: string;
        rows?: {
          elements?: {
            status: string;
            duration?: { value: number };
          }[];
        }[];
      };

      if (data.status !== "OK") {
        throw new Error(
          data.error_message ?? `Distance Matrix status: ${data.status}`,
        );
      }

      const elements = data.rows?.[0]?.elements ?? [];
      for (let di = 0; di < chunk.length; di++) {
        const el = elements[di];
        if (el?.status === "OK" && el.duration?.value != null) {
          matrix[oi][start + di] = el.duration.value;
        }
      }
    }
  }

  return matrix;
}

type DirectionsResponse = {
  status: string;
  error_message?: string;
  routes?: {
    overview_polyline?: { points?: string };
    legs?: {
      duration?: { value: number; text?: string };
      distance?: { value: number };
      summary?: string;
    }[];
    summary?: string;
  }[];
};

/** Decode Google encoded polyline to GeoJSON LineString coordinates [lng,lat]. */
export function decodePolyline(encoded: string): [number, number][] {
  let index = 0;
  const coordinates: [number, number][] = [];
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    coordinates.push([lng / 1e5, lat / 1e5]);
  }

  return coordinates;
}

export async function transitDirections(
  origin: LatLng,
  destination: LatLng,
  personId: string,
  departureTime?: Date,
): Promise<RouteLeg | null> {
  const dep =
    departureTime && departureTime.getTime() > Date.now()
      ? Math.floor(departureTime.getTime() / 1000)
      : "now";

  const url = new URL("https://maps.googleapis.com/maps/api/directions/json");
  url.searchParams.set("origin", toLatLngParam(origin));
  url.searchParams.set("destination", toLatLngParam(destination));
  url.searchParams.set("mode", "transit");
  url.searchParams.set("departure_time", String(dep));
  url.searchParams.set("key", apiKey());

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Directions failed (${res.status})`);
  }

  const data = (await res.json()) as DirectionsResponse;
  if (data.status !== "OK" || !data.routes?.[0]) {
    return null;
  }

  const route = data.routes[0];
  const leg = route.legs?.[0];
  const encoded = route.overview_polyline?.points;
  if (!leg?.duration?.value || !encoded) return null;

  return {
    personId,
    durationSeconds: leg.duration.value,
    distanceMeters: leg.distance?.value ?? 0,
    geometry: {
      type: "LineString",
      coordinates: decodePolyline(encoded),
    },
    summary: route.summary || leg.duration.text || "Transit",
  };
}
