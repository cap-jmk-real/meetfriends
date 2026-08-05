"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { CategoryPicker } from "./CategoryPicker";
import { PeopleEditor } from "./PeopleEditor";
import { ResultsList } from "./ResultsList";
import type { PersonInput, RankedPlace, RouteLeg, SearchResult } from "@/lib/types";
import { readClientJson } from "@/lib/clientApi";

const MapView = dynamic(
  () => import("./MapView").then((m) => m.MapView),
  { ssr: false },
);

export function MeetupApp() {
  const [people, setPeople] = useState<PersonInput[]>([]);
  const [categories, setCategories] = useState<string[]>(["cafe", "park"]);
  const [meetAt, setMeetAt] = useState("");
  const [pinDropMode, setPinDropMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [routes, setRoutes] = useState<RouteLeg[]>([]);

  const onMapClick = useCallback(
    (lat: number, lng: number) => {
      if (!pinDropMode) return;
      setPeople((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          name: `Pin ${prev.length + 1}`,
          lat,
          lng,
        },
      ]);
      setPinDropMode(false);
    },
    [pinDropMode],
  );

  async function findPlaces(ignoreHours = false) {
    setError(null);
    setLoading(true);
    setRoutes([]);
    setSelectedPlaceId(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          people,
          categoryIds: categories,
          meetAt: meetAt || undefined,
          ignoreHours,
        }),
      });
      const data = await readClientJson<SearchResult & { error?: string }>(res);
      if (!res.ok) throw new Error(data.error || "Search failed");
      setResult(data as SearchResult);
      if ((data as SearchResult).places.length === 0) {
        setError(
          ignoreHours
            ? "No suitable places found in the search area."
            : meetAt
              ? "Nothing open at that time (or no venues found). Try again without hours filter."
              : "No suitable places found in the search area.",
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  async function selectPlace(place: RankedPlace) {
    setSelectedPlaceId(place.id);
    setRoutes([]);
    try {
      const res = await fetch("/api/directions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          people,
          destination: { lat: place.lat, lng: place.lng },
          meetAt: meetAt || undefined,
        }),
      });
      const data = await readClientJson<{ legs?: RouteLeg[]; error?: string }>(res);
      if (!res.ok) throw new Error(data.error || "Directions failed");
      setRoutes(data.legs ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Directions failed");
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const places = result?.places ?? [];

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#e8e2d6]">
      <MapView
        people={people}
        places={places}
        selectedPlaceId={selectedPlaceId}
        routes={routes}
        pinDropMode={pinDropMode}
        onMapClick={onMapClick}
      />

      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-end md:justify-start md:p-4 md:pr-[min(100%,24rem)]">
        <header className="pointer-events-auto flex items-center justify-between bg-[#1a1a1a]/90 px-4 py-3 text-white backdrop-blur md:mb-3 md:rounded-none md:bg-[#1a1a1a]/85">
          <div>
            <p className="font-[family-name:var(--font-display)] text-xl tracking-tight">
              MeetFriends
            </p>
            <p className="text-xs text-white/70">Fair meetups in Berlin</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="text-xs text-white/80 underline-offset-2 hover:underline"
          >
            Log out
          </button>
        </header>

        <aside className="pointer-events-auto max-h-[58vh] overflow-y-auto border-t border-[#cfc8bc] bg-[#f7f2e9]/95 p-4 shadow-[0_-8px_30px_rgba(0,0,0,0.12)] backdrop-blur md:max-h-[calc(100dvh-5rem)] md:w-96 md:border md:border-[#cfc8bc] md:shadow-none">
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7a7368]">
              People
            </h2>
            <PeopleEditor
              people={people}
              onChange={setPeople}
              pinDropMode={pinDropMode}
              onTogglePinDrop={() => setPinDropMode((v) => !v)}
            />
          </section>

          <section className="mt-5 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7a7368]">
              Categories
            </h2>
            <CategoryPicker selected={categories} onChange={setCategories} />
          </section>

          <section className="mt-5 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7a7368]">
              Meet time (optional)
            </h2>
            <input
              type="datetime-local"
              value={meetAt}
              onChange={(e) => setMeetAt(e.target.value)}
              className="w-full border border-[#cfc8bc] bg-white px-3 py-2 text-sm outline-none focus:border-[#1a1a1a]"
            />
          </section>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading || people.length === 0 || categories.length === 0}
              onClick={() => findPlaces(false)}
              className="bg-[#1a1a1a] px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40"
            >
              {loading ? "Searching…" : "Find places"}
            </button>
            {meetAt && result?.meta.meetAtApplied && places.length === 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={() => findPlaces(true)}
                className="border border-[#1a1a1a] px-4 py-2.5 text-sm"
              >
                Search without hours
              </button>
            )}
          </div>

          {error && (
            <p className="mt-3 text-sm text-[#9b2226]" role="alert">
              {error}
            </p>
          )}

          <section className="mt-5 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7a7368]">
              Suggestions
            </h2>
            <ResultsList
              places={places}
              people={people}
              selectedPlaceId={selectedPlaceId}
              meetAtApplied={Boolean(result?.meta.meetAtApplied)}
              onSelect={(id) => {
                const place = places.find((p) => p.id === id);
                if (place) void selectPlace(place);
              }}
            />
          </section>
        </aside>
      </div>
    </div>
  );
}
