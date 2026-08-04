# MeetFriends MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a password-protected Next.js app that finds fair Berlin meetup venues (OSM places + Google transit times) for any group size.

**Architecture:** Next.js App Router with MapLibre UI; Photon geocode, Overpass venues, Google Distance Matrix/Directions for transit+walk; shared-password session cookie; pure functions for Berlin bounds, opening hours, and fairness scoring.

**Tech Stack:** Next.js (latest), TypeScript, MapLibre GL, Vitest, `opening_hours`, `jose` (signed cookies), Photon, Overpass, Google Maps Platform (Distance Matrix + Directions).

## Global Constraints

- Berlin only — reject coordinates outside Berlin bbox.
- Travel mode: Google `transit` only (includes walking legs).
- Auth: shared `APP_PASSWORD` + HTTP-only signed cookie; no accounts.
- API keys server-side only (`GOOGLE_MAPS_API_KEY`).
- Meet time optional; when set, exclude known-closed OSM venues; label missing hours as “hours unknown”.
- Fairness: sort by max travel time ascending, then average ascending; show per-person times.
- Mobile-first MapLibre UI.
- Spec: `docs/superpowers/specs/2026-08-04-meetfriends-design.md`

## File structure

```
src/app/layout.tsx
src/app/page.tsx                    # main protected UI
src/app/login/page.tsx
src/app/globals.css
src/app/api/auth/login/route.ts
src/app/api/auth/logout/route.ts
src/app/api/geocode/route.ts
src/app/api/search/route.ts
src/app/api/directions/route.ts
src/middleware.ts
src/lib/auth.ts
src/lib/berlin.ts
src/lib/categories.ts
src/lib/scoring.ts
src/lib/openingHours.ts
src/lib/photon.ts
src/lib/overpass.ts
src/lib/googleMaps.ts
src/lib/search.ts
src/lib/types.ts
src/components/MapView.tsx
src/components/MeetupApp.tsx
src/components/PeopleEditor.tsx
src/components/CategoryPicker.tsx
src/components/ResultsList.tsx
.env.example
vitest.config.ts
src/lib/berlin.test.ts
src/lib/scoring.test.ts
src/lib/openingHours.test.ts
```

---

### Task 1: Scaffold Next.js + Vitest + core pure libs

**Files:**
- Create: Next.js app (src/), `package.json`, `vitest.config.ts`, `.env.example`
- Create: `src/lib/types.ts`, `berlin.ts`, `scoring.ts`, `openingHours.ts`, `categories.ts` + tests

**Interfaces:**
- Produces:
  - `isInBerlin(lat: number, lng: number): boolean`
  - `BERLIN_BBOX: { south, west, north, east }`
  - `scoreCandidate(timesSeconds: number[]): { maxSeconds, avgSeconds }`
  - `rankCandidates<T extends { timesSeconds: number[] }>(items: T[]): T[]`
  - `hoursStatus(openingHours: string | undefined, at: Date): 'open' | 'closed' | 'unknown'`
  - `VENUE_CATEGORIES` id → OSM Overpass tag fragments

- [ ] **Step 1:** `npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --turbopack --yes` (use non-interactive flags; keep existing `docs/` and `.gitignore`)

- [ ] **Step 2:** Add deps: `maplibre-gl`, `opening_hours`, `jose`, `vitest`, `@vitejs/plugin-react` (or vitest node env for pure libs). Add scripts `"test": "vitest run"`.

- [ ] **Step 3:** Write failing tests for berlin / scoring / openingHours.

- [ ] **Step 4:** Implement libs until tests pass.

- [ ] **Step 5:** Commit `feat: scaffold app and core scoring libs`

---

### Task 2: Auth (password + middleware)

**Files:**
- Create: `src/lib/auth.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts`, `src/app/login/page.tsx`, `src/middleware.ts`

**Interfaces:**
- Produces: `createSessionToken()`, `verifySessionToken(token)`, cookie name `mf_session`, 30-day maxAge
- Login `POST { password }` → Set-Cookie or 401
- Middleware: allow `/login`, `/api/auth/login`, static; else require valid session

- [ ] **Step 1:** Implement auth helpers with `jose` HS256 using `SESSION_SECRET`.
- [ ] **Step 2:** Login/logout routes + login page UI.
- [ ] **Step 3:** Middleware protection.
- [ ] **Step 4:** Manual: wrong password 401; right password redirects to `/`.
- [ ] **Step 5:** Commit `feat: add shared-password session auth`

---

### Task 3: External clients + search pipeline

**Files:**
- Create: `src/lib/photon.ts`, `overpass.ts`, `googleMaps.ts`, `search.ts`
- Create: `src/app/api/geocode/route.ts`, `search/route.ts`, `directions/route.ts`

**Interfaces:**
- `geocodeBerlin(query: string): Promise<GeocodeHit[]>`
- `fetchVenues(bbox, categoryIds): Promise<Venue[]>`
- `transitMatrix(origins, destinations, departureTime?: Date): Promise<(number|null)[][]>` — seconds or null
- `transitDirections(origin, destination, departureTime?: Date)` — polyline + duration
- `runMeetupSearch(input: SearchInput): Promise<SearchResult>`
- Google transit Distance Matrix: batch as 1 origin × ≤25 destinations per person
- Cap candidates at 25 before matrix calls
- Search body: `{ people: {id,name?,lat,lng}[], categoryIds: string[], meetAt?: string, ignoreHours?: boolean }`

- [ ] **Step 1:** Implement Photon + Overpass + Google clients.
- [ ] **Step 2:** Implement `runMeetupSearch` (region → venues → hours filter → matrix → rank → top 10).
- [ ] **Step 3:** Wire API routes; return clear JSON errors.
- [ ] **Step 4:** Commit `feat: add geocode, venue, and fair-search APIs`

---

### Task 4: Map UI + meetup flow

**Files:**
- Create: `src/components/MapView.tsx`, `MeetupApp.tsx`, `PeopleEditor.tsx`, `CategoryPicker.tsx`, `ResultsList.tsx`
- Modify: `src/app/page.tsx`, `globals.css`

**Interfaces:**
- MeetupApp owns state: people, categories, meetAt, results, selectedPlaceId, loading/error
- MapView: people pins, result markers, optional route layers; pin-drop mode; fit bounds
- PeopleEditor: search (calls `/api/geocode`), use my location, remove, optional name
- On Find places → `POST /api/search`; on select result → `POST /api/directions` per person (or batch) for polylines

- [ ] **Step 1:** Build MeetupApp shell + CategoryPicker + PeopleEditor.
- [ ] **Step 2:** MapLibre map (Carto Voyager tiles), markers, pin drop.
- [ ] **Step 3:** Results list + empty/error states (retry without hours).
- [ ] **Step 4:** Wire page + logout; polish mobile layout.
- [ ] **Step 5:** Commit `feat: add map UI and meetup search flow`

---

### Task 5: Env docs, README, verify

**Files:**
- Create/update: `.env.example`, `README.md`

- [ ] **Step 1:** Document required env vars and local run steps.
- [ ] **Step 2:** `npm test` + `npm run build` must pass.
- [ ] **Step 3:** Commit `docs: add README and env example`; push branch.

---

## Spec coverage checklist

- Password gate → Task 2
- Berlin-only → Task 1 + 3
- Transit+walk → Task 3 (Google transit)
- Any group size + fairness ranking → Task 1 scoring + Task 3
- Category multi-select → Task 1 categories + Task 4
- Search / pin / geolocation → Task 4
- Optional meet time + hours → Task 1 openingHours + Task 3
- Map + ranked list + per-person times → Task 4
- Unit tests scoring/berlin/hours → Task 1
