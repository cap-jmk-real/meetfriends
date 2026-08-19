"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CategoryPicker } from "./CategoryPicker";
import { PeopleEditor } from "./PeopleEditor";
import { ResultsList } from "./ResultsList";
import { TravelDetails } from "./TravelDetails";
import { decodeState, encodeState } from "@/lib/share";
import type {
  Cluster,
  PersonInput,
  RankedPlace,
  RouteLeg,
  SearchResult,
  ShareMeetupState,
  TravelMode,
} from "@/lib/types";
import { readClientJson } from "@/lib/clientApi";
import { TRAVEL_MODE_OPTIONS } from "@/lib/types";

const MapView = dynamic(
  () => import("./MapView").then((m) => m.MapView),
  { ssr: false },
);

export function MeetupApp() {
  const router = useRouter();
  const [people, setPeople] = useState<PersonInput[]>([]);
  const [categories, setCategories] = useState<string[]>(["cafe", "park"]);
  const [meetAt, setMeetAt] = useState("");
  const [pinDropMode, setPinDropMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [routes, setRoutes] = useState<RouteLeg[]>([]);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [more, setMore] = useState(0);
  const [travelMode, setTravelMode] = useState<TravelMode>("transit");
  const [loadingMore, setLoadingMore] = useState(false);
  const [copied, setCopied] = useState(false);

  const hydratedRef = useRef(false);
  const autoSearchRef = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("s");
    const state = token ? decodeState(token) : null;
    if (state && state.people.length > 0) {
      autoSearchRef.current = true;
      setTimeout(() => {
        setPeople(
          state.people.map((p) => ({
            id: crypto.randomUUID(),
            name: p.name,
            lat: p.lat,
            lng: p.lng,
          })),
        );
        setCategories(state.categories.length > 0 ? state.categories : ["cafe", "park"]);
        setMeetAt(state.meetAt);
      }, 0);
    }
    hydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    if (!autoSearchRef.current) return;
    autoSearchRef.current = false;
    if (people.length > 0 && categories.length > 0) {
      void findPlaces(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, categories]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      const state: ShareMeetupState = {
        people: people.map((p) => ({
          name: p.name,
          lat: p.lat,
          lng: p.lng,
        })),
        categories,
        meetAt,
      };
      url.searchParams.set("s", encodeState(state));
      window.history.replaceState(null, "", url.toString());
    }, 250);
    return () => clearTimeout(timer);
  }, [people, categories, meetAt]);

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

  async function findPlaces(
    ignoreHours = false,
    clusterOverride?: string | null,
    moreOverride?: number,
  ) {
    setError(null);
    const activeMore = moreOverride ?? more;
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
          more: activeMore,
          travelMode,
          clusterId: clusterOverride !== undefined ? clusterOverride ?? undefined : selectedClusterId ?? undefined,
        }),
      });
      const data = await readClientJson<SearchResult & { error?: string }>(res);
      if (!res.ok) throw new Error(data.error || "Search failed");

      const loadingMore = moreOverride !== undefined && moreOverride > (more);
      const prevPlaces = result?.places ?? [];

      if (loadingMore) {
        const newPlaces = (data as SearchResult).places;
        const existing = new Set(prevPlaces.map((p) => p.id));
        setResult({
          ...(data as SearchResult),
          places: [
            ...prevPlaces,
            ...newPlaces.filter((p) => !existing.has(p.id)),
          ],
        });
      } else {
        setResult(data as SearchResult);
      }

      const shownCount = loadingMore
        ? prevPlaces.length + (data as SearchResult).places.length
        : (data as SearchResult).places.length;

      if (shownCount === 0) {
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

  async function selectCluster(clusterId: string | null) {
    setSelectedClusterId(clusterId);
    setMore(0);
    await findPlaces(false, clusterId);
  }

  async function loadMore() {
    if (!result?.meta.canLoadMore) return;
    const next = more + 1;
    setMore(next);
    setLoadingMore(true);
    try {
      await findPlaces(false, undefined, next);
    } finally {
      setLoadingMore(false);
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
          travelMode,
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
    router.replace("/login");
    router.refresh();
  }

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy the link");
    }
  }

  const places = result?.places ?? [];
  const clusters = result?.clusters ?? [];
  const selectedPlace = places.find((p) => p.id === selectedPlaceId) ?? null;

  function clusterCount(cluster: Cluster): number {
    return places.filter((p) => p.clusterId === cluster.id).length;
  }

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#e8e2d6]">
      <MapView
        people={people}
        places={places}
        selectedPlaceId={selectedPlaceId}
        routes={routes}
        pinDropMode={pinDropMode}
        selectedClusterId={selectedClusterId}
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
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={copyShareLink}
              className="text-xs text-white/80 underline-offset-2 hover:underline"
              title="Copy a shareable link with the current setup"
            >
              {copied ? "Copied!" : "Share link"}
            </button>
            <button
              type="button"
              onClick={logout}
              className="text-xs text-white/80 underline-offset-2 hover:underline"
            >
              Log out
            </button>
          </div>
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
              Travel mode
            </h2>
            <div className="flex flex-wrap gap-2">
              {TRAVEL_MODE_OPTIONS.map((opt) => {
                const on = travelMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTravelMode(opt.id)}
                    className={
                      on
                        ? "border border-[#1a1a1a] bg-[#f5d76e] px-3 py-1.5 text-sm font-medium text-[#1a1a1a]"
                        : "border border-[#cfc8bc] bg-white/80 px-3 py-1.5 text-sm text-[#4a453c] hover:border-[#1a1a1a]"
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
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
              onClick={() => {
                setMore(0);
                void findPlaces(false);
              }}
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

          {clusters.length > 0 && (
            <section className="mt-5 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7a7368]">
                Clusters
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => selectCluster(null)}
                  className={
                    selectedClusterId === null
                      ? "border border-[#1a1a1a] bg-[#f5d76e] px-3 py-1.5 text-sm font-medium text-[#1a1a1a]"
                      : "border border-[#cfc8bc] bg-white/80 px-3 py-1.5 text-sm text-[#4a453c] hover:border-[#1a1a1a]"
                  }
                >
                  All ({places.length})
                </button>
                {clusters.map((cluster) => (
                  <button
                    key={cluster.id}
                    type="button"
                    onClick={() => selectCluster(cluster.id)}
                    className={
                      selectedClusterId === cluster.id
                        ? "border border-[#1a1a1a] bg-[#f5d76e] px-3 py-1.5 text-sm font-medium text-[#1a1a1a]"
                        : "border border-[#cfc8bc] bg-white/80 px-3 py-1.5 text-sm text-[#4a453c] hover:border-[#1a1a1a]"
                    }
                  >
                    {cluster.name} ({clusterCount(cluster)})
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="mt-5 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7a7368]">
              Suggestions
            </h2>
            <ResultsList
              places={places}
              people={people}
              clusters={clusters}
              selectedPlaceId={selectedPlaceId}
              meetAtApplied={Boolean(result?.meta.meetAtApplied)}
              onSelect={(id) => {
                const place = places.find((p) => p.id === id);
                if (place) void selectPlace(place);
              }}
            />
            {places.length > 0 && result?.meta.canLoadMore && (
              <div className="mt-3">
                <button
                  type="button"
                  disabled={loading || loadingMore}
                  onClick={() => void loadMore()}
                  className="w-full border border-[#1a1a1a] bg-white/80 px-3 py-2 text-sm text-[#1a1a1a] hover:bg-white disabled:opacity-40"
                >
                  {loadingMore
                    ? "Loading more…"
                    : more === 0
                      ? `Load more (${result.meta.candidateCount} shown)`
                      : "Load more"}
                </button>
              </div>
            )}
          </section>

          {selectedPlace && (
            <TravelDetails
              people={people}
              place={selectedPlace}
              routes={routes}
              meetAt={meetAt}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
