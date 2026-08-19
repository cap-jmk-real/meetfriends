"use client";

import type { LatLng } from "@/lib/types";

const EMBED_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY?.trim();

export function directionsUrl(
  destination: LatLng,
  opts?: {
    origin?: LatLng;
    travelmode?: "transit" | "walking" | "bicycling" | "driving";
  },
): string {
  const params = new URLSearchParams({
    api: "1",
    destination: `${destination.lat},${destination.lng}`,
  });
  if (opts?.origin) {
    params.set("origin", `${opts.origin.lat},${opts.origin.lng}`);
  }
  if (opts?.travelmode) {
    params.set("travelmode", opts.travelmode);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function placeUrl(place: {
  lat: number;
  lng: number;
  name?: string;
  address?: string;
}): string {
  const query = place.address
    ? [place.name, place.address].filter(Boolean).join(", ")
    : `${place.lat},${place.lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function fmt(v: number) {
  return Math.abs(v) < 1e-9 ? 0 : v;
}

export function GoogleMapsPreview({
  place,
  origin,
}: {
  place: { lat: number; lng: number; name: string; address?: string };
  origin?: LatLng;
}) {
  const dest = { lat: place.lat, lng: place.lng };
  const link = origin
    ? directionsUrl(dest, { origin, travelmode: "transit" })
    : placeUrl(place);
  return (
    <div className="mt-3">
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1f6f8b] underline-offset-2 hover:underline"
      >
        <svg
          aria-hidden
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M21 8L9 19l-9-9" />
        </svg>
        Open in Google Maps
      </a>

      {EMBED_KEY && (
        <iframe
          title={`Google Maps preview: ${place.name}`}
          width="100%"
          height="220"
          style={{ border: 0, marginTop: 8 }}
          loading="lazy"
          allowFullScreen
          src={`https://www.google.com/maps/embed/v1/place?key=${EMBED_KEY}&q=${fmt(place.lat)},${fmt(place.lng)}`}
        />
      )}
    </div>
  );
}
