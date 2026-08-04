# MeetFriends — Design Spec

**Date:** 2026-08-04  
**Status:** Approved for implementation planning  
**Stack:** Next.js (App Router), MapLibre, OSM (geocode + venues), Google (transit travel times)

## Goal

A password-protected web app for friends in Berlin: enter everyone’s locations, optionally a meet time and venue categories, and get ranked meeting places that are interesting and fair by transit + walking travel time.

## Product requirements

| Requirement | Decision |
|---|---|
| Audience | Personal tool for friends (not a public product) |
| Auth | Shared password only — no user accounts |
| City | Berlin only |
| Travel modes | Public transit + walking (combined, via Google transit routing) |
| Group size | Any size (1+ people) |
| Venue types | Multi-select categories per search |
| Fairness | Rank by minimizing max travel time, then average; show per-person times |
| Location input | Address/place search, map pin drop, current location |
| Meet time | Optional; when set, prefer/filter by opening hours |

## User flow

1. User unlocks the app with a shared password (session cookie, ~30 days).
2. Adds people: search, drop pin, or use current location; optional display name per person.
3. Selects venue categories (multi-select).
4. Optionally sets a “meet at” datetime.
5. Taps **Find places**.
6. Sees a map + ranked list of suggestions.
7. Each suggestion shows: name, category, per-person travel time, fairness summary (max / average), and open/closed or “hours unknown” when a meet time is set.
8. Selecting a place highlights it and shows everyone’s travel times (and route summary when available).

## Architecture

### Application

- **Next.js (latest App Router)** single web app, mobile-first UI.
- Map rendered with **MapLibre GL** (OSM raster/vector tiles).
- All third-party API keys live **server-side only** (Route Handlers / server actions). Browser never sees Google or Overpass credentials beyond what’s required for public tile URLs.

### Auth

- Env var `APP_PASSWORD` (or equivalent).
- Login posts password → server validates → sets HTTP-only signed session cookie.
- Middleware protects app routes; `/login` is public.
- No per-user accounts, roles, or password reset UI. Rotate by changing the env var.

### External services

| Concern | Provider | Notes |
|---|---|---|
| Geocoding / search | Photon (OSM-based), Berlin-biased | Restrict results to Berlin bounding box |
| Map tiles | OSM-compatible tiles via MapLibre | Respect tile usage policy |
| Venues + hours | Overpass API (OSM) | Filter by category tags; read `opening_hours` |
| Travel times (batch) | Google Distance Matrix | `mode=transit`; departure = meet time or now; used to score candidates |
| Route on select | Google Directions | Same mode/time; polyline + summary when user taps a place |

### Search algorithm

1. Collect N person coordinates (Berlin-validated).
2. Build a search region: bounding box of people + padding toward geographic center (enough to catch fair midpoints, not all of Berlin blindly).
3. Query Overpass for candidate venues matching selected categories inside the region.
4. Cap candidates (target ~40) by proximity to the group center / density to control API cost and latency.
5. For each (person, candidate) pair, request transit+walk travel duration at the chosen departure time.
6. Score each candidate:
   - **Primary:** minimize maximum travel time across people (fairness).
   - **Secondary:** minimize average travel time.
7. Return top N (e.g. 10) with per-person times and scores for the UI.

### Fairness & special cases

- **1 person:** skip fairness ranking; return nearby category matches sorted by travel time (or distance if routing fails).
- **Meet time set:** parse OSM `opening_hours` and exclude known-closed venues; venues with missing hours stay included but labeled **hours unknown**.
- **Meet time unset:** do not filter by hours; do not show open/closed badges.
- **Routing failure** for a leg: drop that candidate or mark incomplete — never fail the whole search for one bad pair.
- **Outside Berlin:** reject coordinates / geocode results outside the Berlin area with a clear message before searching.
- **Empty results:** explain why (e.g. nothing open) and offer retry without hours filter when a meet time was set.
- **Upstream errors / quota:** clear retry message; do not corrupt session.

## Venue categories (v1)

Multi-select mapped to OSM tags (exact tag mapping finalized in implementation):

- Cafés
- Parks / green spaces
- Bars
- Restaurants
- Cultural (museums, galleries, landmarks / notable plazas)

## UI outline

- **Login:** single password field.
- **Main:** full-bleed map; controls in a bottom sheet (mobile) / side panel (desktop).
- **People list:** add/remove, color-coded pins on map.
- **Filters:** category chips, optional datetime.
- **Results:** ranked list synced with map markers; select to focus and show per-person times.

## Configuration (env)

- `APP_PASSWORD` — shared gate
- `SESSION_SECRET` — cookie signing
- `GOOGLE_MAPS_API_KEY` — server-only routing
- Optional: Overpass endpoint override, tile URL, Berlin bbox constants

## Out of scope (v1)

- User accounts, OAuth, invite links with auth
- Saved search history / favorites
- Bike or car routing modes
- Cities other than Berlin
- Native mobile apps
- Monetization, venue claiming, reviews
- Real-time BVG disruption overlays beyond what Google transit returns

## Success criteria

- Two or more people in Berlin get a ranked list of places with visible per-person transit+walk times in one flow.
- Optional meet time correctly excludes venues that OSM reports as closed; unknown hours are labeled, not silently treated as open.
- Unauthenticated users cannot access the map/search UI.
- App remains usable on a phone viewport.

## Testing (lightweight)

- Unit tests for scoring (max/avg), Berlin bounds check, and opening-hours include/exclude logic with fixtures.
- Manual check: 2-person and 4-person searches, with and without meet time, password gate.
