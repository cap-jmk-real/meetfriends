# MeetFriends

Password-protected web app that finds fair meetup spots in Berlin: enter everyone’s locations, pick venue categories, optionally set a meet time, and get ranked places by transit + walking travel time.

## Stack

- Next.js (App Router)
- MapLibre + CARTO/OSM basemap
- Photon (geocoding), Overpass (venues), BVG transport.rest (transit + walking — free, no key)

## Setup

1. Copy env file and fill values:

```bash
cp .env.example .env.local
```

2. Install and run:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and log in with `APP_PASSWORD`.

## Production

Live at **https://meet.d3bu7.com** (homelab k3s + blackpearl edge). Deploy docs: `homelab-k3s/docs/meetfriends-homelab.md`.

## Scripts

- `npm run dev` — local server
- `npm test` — unit tests (Berlin bounds, scoring, opening hours)
- `npm run build` — production build

## Design

- Spec: `docs/superpowers/specs/2026-08-04-meetfriends-design.md`
- Plan: `docs/superpowers/plans/2026-08-04-meetfriends-mvp.md`
