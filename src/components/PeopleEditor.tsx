"use client";

import { useState } from "react";
import { PERSON_COLORS } from "@/lib/colors";
import type { GeocodeHit, PersonInput } from "@/lib/types";
import { readClientJson } from "@/lib/clientApi";

type Props = {
  people: PersonInput[];
  onChange: (people: PersonInput[]) => void;
  pinDropMode: boolean;
  onTogglePinDrop: () => void;
};

export function PeopleEditor({
  people,
  onChange,
  pinDropMode,
  onTogglePinDrop,
}: Props) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<GeocodeHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    setError(null);
    setSearching(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
      const data = await readClientJson<{ hits?: GeocodeHit[]; error?: string }>(res);
      if (!res.ok) throw new Error(data.error || "Search failed");
      setHits(data.hits ?? []);
      if ((data.hits ?? []).length === 0) {
        setError("No Berlin matches");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  function addHit(hit: GeocodeHit) {
    const id = crypto.randomUUID();
    onChange([
      ...people,
      {
        id,
        name: hit.label.split(",")[0] || `Person ${people.length + 1}`,
        lat: hit.lat,
        lng: hit.lng,
      },
    ]);
    setHits([]);
    setQuery("");
  }

  function useMyLocation() {
    setError(null);
    if (!navigator.geolocation) {
      setError("Geolocation not available");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange([
          ...people,
          {
            id: crypto.randomUUID(),
            name: `Person ${people.length + 1}`,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          },
        ]);
      },
      () => setError("Could not read your location"),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function remove(id: string) {
    onChange(people.filter((p) => p.id !== id));
  }

  function rename(id: string, name: string) {
    onChange(people.map((p) => (p.id === id ? { ...p, name } : p)));
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && search()}
          placeholder="Search address in Berlin"
          className="min-w-0 flex-1 border border-[#cfc8bc] bg-white px-3 py-2 text-sm outline-none focus:border-[#1a1a1a]"
        />
        <button
          type="button"
          onClick={search}
          disabled={searching || !query.trim()}
          className="bg-[#1a1a1a] px-3 py-2 text-sm text-white disabled:opacity-40"
        >
          {searching ? "…" : "Add"}
        </button>
      </div>

      {hits.length > 0 && (
        <ul className="max-h-36 overflow-auto border border-[#cfc8bc] bg-white text-sm">
          {hits.map((hit, i) => (
            <li key={`${hit.lat}-${hit.lng}-${i}`}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left hover:bg-[#f3eee4]"
                onClick={() => addHit(hit)}
              >
                {hit.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={useMyLocation}
          className="border border-[#cfc8bc] px-3 py-1.5 text-sm hover:border-[#1a1a1a]"
        >
          Use my location
        </button>
        <button
          type="button"
          onClick={onTogglePinDrop}
          className={
            pinDropMode
              ? "border border-[#1a1a1a] bg-[#f5d76e] px-3 py-1.5 text-sm"
              : "border border-[#cfc8bc] px-3 py-1.5 text-sm hover:border-[#1a1a1a]"
          }
        >
          {pinDropMode ? "Tap map to drop pin…" : "Drop pin on map"}
        </button>
      </div>

      {error && <p className="text-sm text-[#9b2226]">{error}</p>}

      <ul className="space-y-2">
        {people.map((person, i) => (
          <li key={person.id} className="flex items-center gap-2">
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ background: PERSON_COLORS[i % PERSON_COLORS.length] }}
            />
            <input
              value={person.name ?? ""}
              onChange={(e) => rename(person.id, e.target.value)}
              className="min-w-0 flex-1 border-b border-transparent bg-transparent text-sm outline-none focus:border-[#cfc8bc]"
            />
            <button
              type="button"
              onClick={() => remove(person.id)}
              className="text-xs text-[#7a7368] hover:text-[#9b2226]"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
