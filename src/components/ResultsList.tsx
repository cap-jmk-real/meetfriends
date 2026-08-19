"use client";

import { useState } from "react";
import { categoryById } from "@/lib/categories";
import { formatDuration } from "@/lib/scoring";
import { placeUrl } from "./GoogleMapsPreview";
import type { Cluster, PersonInput, RankedPlace, TravelMode } from "@/lib/types";
import { TRAVEL_MODE_OPTIONS } from "@/lib/types";
import { PERSON_COLORS } from "@/lib/colors";

const MODE_ORDER: TravelMode[] = ["transit", "walk", "bike", "car"];

function shortLabel(mode: TravelMode): string {
  return TRAVEL_MODE_OPTIONS.find((o) => o.id === mode)?.label ?? mode;
}

type Props = {
  places: RankedPlace[];
  people: PersonInput[];
  clusters?: Cluster[];
  selectedPlaceId: string | null;
  onSelect: (id: string) => void;
  meetAtApplied: boolean;
};

export function ResultsList({
  places,
  people,
  clusters = [],
  selectedPlaceId,
  onSelect,
  meetAtApplied,
}: Props) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function copyAddress(id: string, address: string) {
    try {
      await navigator.clipboard.writeText(address);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // Clipboard unavailable — selecting the row is still fine.
    }
  }

  if (places.length === 0) {
    return (
      <p className="text-sm text-[#7a7368]">
        No places yet — add people, pick categories, then find places.
      </p>
    );
  }

  return (
    <ol className="space-y-2">
      {places.map((place, index) => {
        const selected = place.id === selectedPlaceId;
        const cat = categoryById(place.categoryId);
        const clusterName = place.clusterId
          ? clusters.find((c) => c.id === place.clusterId)?.name
          : undefined;
        return (
          <li key={place.id}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => onSelect(place.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onSelect(place.id);
              }}
              className={
                selected
                  ? "w-full cursor-pointer border border-[#1a1a1a] bg-[#fff8e7] px-3 py-2 text-left"
                  : "w-full cursor-pointer border border-[#cfc8bc] bg-white/70 px-3 py-2 text-left hover:border-[#1a1a1a]"
              }
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-[#1a1a1a]">
                  {index + 1}. {place.name}
                </span>
                <span className="shrink-0 text-xs text-[#7a7368]">
                  max {formatDuration(place.maxSeconds)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#5c564c]">
                <span>{cat?.label ?? place.categoryId}</span>
                {clusterName && <span>· {clusterName}</span>}
                <span>avg {formatDuration(place.avgSeconds)}</span>
                {meetAtApplied && place.hoursStatus && (
                  <span>
                    {place.hoursStatus === "open"
                      ? "Open"
                      : place.hoursStatus === "closed"
                        ? "Closed"
                        : "Hours unknown"}
                  </span>
                )}
              </div>
              {place.address && (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-xs text-[#5c564c]">
                    {place.address}
                  </span>
                  <div className="flex shrink-0 items-center gap-3">
                    <a
                      href={placeUrl(place)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs font-medium text-[#1f6f8b] underline-offset-2 hover:underline"
                    >
                      Maps
                    </a>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (place.address) void copyAddress(place.id, place.address);
                      }}
                      className="text-xs font-medium text-[#1f6f8b] underline-offset-2 hover:underline disabled:opacity-50"
                      disabled={copiedId === place.id}
                    >
                      {copiedId === place.id ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              )}
              <ul className="mt-2 space-y-0.5">
                {place.timesSeconds.map((t, i) => (
                  <li key={people[i]?.id ?? i} className="flex items-center gap-2 text-xs">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{
                        background: PERSON_COLORS[i % PERSON_COLORS.length],
                      }}
                    />
                    <span className="text-[#5c564c]">
                      {people[i]?.name || `Person ${i + 1}`}: {formatDuration(t)}
                    </span>
                  </li>
                ))}
              </ul>
              {place.timesByMode && (
                <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#7a7368]">
                  {MODE_ORDER.filter((m) => place.timesByMode?.[m]).map((m) => {
                    const times = place.timesByMode?.[m];
                    const shown = times ? Math.max(...times) : null;
                    return (
                      <li key={m} title={shortLabel(m)}>
                        {shortLabel(m)} {shown == null ? "—" : formatDuration(shown)}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
