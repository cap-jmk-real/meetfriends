"use client";

import { formatDuration } from "@/lib/scoring";
import { GoogleMapsPreview, directionsUrl } from "./GoogleMapsPreview";
import type { PersonInput, RankedPlace, RouteLeg, RouteSegment, TravelMode } from "@/lib/types";
import { TRAVEL_MODE_OPTIONS } from "@/lib/types";
import { PERSON_COLORS } from "@/lib/colors";

type Props = {
  people: PersonInput[];
  place: RankedPlace;
  routes: RouteLeg[];
  meetAt: string;
};

function toLocalDate(iso?: string): Date | undefined {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t) : undefined;
}

function timeLabel(date: Date): string {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function modeLabel(mode: TravelMode): string {
  return TRAVEL_MODE_OPTIONS.find((o) => o.id === mode)?.label ?? mode;
}

function segmentLabel(seg: RouteSegment): string {
  if (seg.mode === "walk") return "Walk";
  if (seg.mode === "transit") return seg.line ? `Line ${seg.line}` : "Transit";
  return modeLabel(seg.mode);
}

function mapsTravelMode(
  mode: TravelMode,
): "transit" | "walking" | "bicycling" | "driving" {
  switch (mode) {
    case "transit":
      return "transit";
    case "walk":
      return "walking";
    case "bike":
      return "bicycling";
    case "car":
      return "driving";
  }
}

export function TravelDetails({ people, place, routes, meetAt }: Props) {
  const dest = { lat: place.lat, lng: place.lng };
  const meetDate = meetAt ? toLocalDate(meetAt) : undefined;

  const hasRoutes = routes.length > 0;
  if (!hasRoutes) return null;

  const totalPeople = people.length;

  return (
    <section className="mt-4 space-y-2">
      <details className="group border border-[#cfc8bc] bg-white/70">
        <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#7a7368]">
          <span>How to get there ({totalPeople} people)</span>
          <svg
            aria-hidden
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="transition-transform group-open:rotate-180"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </summary>

        <div className="px-3 pb-3">
          <ul className="space-y-3">
            {people.map((person, i) => {
              const leg = routes.find((r) => r.personId === person.id);
              const color = PERSON_COLORS[i % PERSON_COLORS.length];
              return (
                <li key={person.id ?? i} className="border-t border-[#eee9e1] pt-3 first:border-0 first:pt-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-[#1a1a1a]">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ background: color }}
                      />
                      {person.name || `Person ${i + 1}`}
                    </span>
                    {leg ? (
                      <span className="text-xs text-[#5c564c]">
                        {formatDuration(leg.durationSeconds)} · {leg.summary}
                      </span>
                    ) : (
                      <span className="text-xs text-[#9b2226]">No route</span>
                    )}
                  </div>

                  {leg && meetDate && (
                    <div className="mt-2 space-y-0.5 text-xs text-[#5c564c]">
                      {leg.mode === "transit" ? (
                        <LeaveBy
                          meetDate={meetDate}
                          transitLeaveBy={toLocalDate(leg.transitLeaveBy)}
                          walkLeaveBy={toLocalDate(leg.walkLeaveBy)}
                          transitDuration={leg.durationSeconds}
                          walkOnlySeconds={leg.walkOnlySeconds}
                        />
                      ) : (
                        <div className="flex justify-between gap-2">
                          <span>{modeLabel(leg.mode ?? "walk")} — leave by</span>
                          <span className="text-[#1a1a1a] font-medium">
                            {leg.leaveBy
                              ? timeLabel(toLocalDate(leg.leaveBy) ?? new Date())
                              : "—"}
                            <span className="text-[#7a7368]">
                              {" "}
                              ({formatDuration(leg.durationSeconds)})
                            </span>
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {leg && (
                    <ul className="mt-2 space-y-1 text-xs text-[#5c564c]">
                      {leg.segments.map((seg, si) => (
                        <li
                          key={si}
                          className="flex justify-between gap-2"
                        >
                          <span
                            className={
                              seg.mode === "walk"
                                ? "text-blue-700"
                                : "text-[#1a1a1a] font-medium"
                            }
                          >
                            {segmentLabel(seg)}
                          </span>
                          <span>
                            {formatDuration(seg.durationSeconds)}
                            {seg.distanceMeters
                              ? ` (${Math.round(seg.distanceMeters)} m)`
                              : ""}
                          </span>
                        </li>
                      ))}
                      {leg.mode === "transit" && (
                        <li className="flex justify-between gap-2 border-t border-[#eee9e1] pt-1">
                          <span>Walk vs transit</span>
                          <span>
                            {formatDuration(leg.walkingSeconds)} walking /{" "}
                            {formatDuration(leg.transitSeconds)} in transit
                          </span>
                        </li>
                      )}
                    </ul>
                  )}

                  {leg && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a
                        href={directionsUrl(dest, {
                          origin: { lat: person.lat, lng: person.lng },
                          travelmode: mapsTravelMode(leg.mode ?? "walk"),
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-[#1f6f8b] underline-offset-2 hover:underline"
                      >
                        Directions (Google Maps)
                      </a>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <GoogleMapsPreview place={{ ...dest, name: place.name }} />
        </div>
      </details>
    </section>
  );
}

function LeaveBy({
  meetDate,
  transitLeaveBy,
  walkLeaveBy,
  transitDuration,
  walkOnlySeconds,
}: {
  meetDate: Date;
  transitLeaveBy?: Date;
  walkLeaveBy?: Date;
  transitDuration: number;
  walkOnlySeconds: number;
}) {
  const meet = timeLabel(meetDate);
  return (
    <>
      <div className="flex justify-between gap-2">
        <span>Arrive by</span>
        <span className="text-[#1a1a1a] font-medium">{meet}</span>
      </div>
      <div className="flex justify-between gap-2">
        <span>Transit — leave by</span>
        <span className="text-[#1a1a1a] font-medium">
          {transitLeaveBy ? timeLabel(transitLeaveBy) : "—"}
          <span className="text-[#7a7368]">
            {" "}
            ({formatDuration(transitDuration)})
          </span>
        </span>
      </div>
      <div className="flex justify-between gap-2">
        <span>Walking — leave by</span>
        <span className="text-[#1a1a1a] font-medium">
          {walkLeaveBy ? timeLabel(walkLeaveBy) : "—"}
          <span className="text-[#7a7368]">
            {" "}
            ({formatDuration(walkOnlySeconds)})
          </span>
        </span>
      </div>
    </>
  );
}
