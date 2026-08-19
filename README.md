# MeetFriends

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Find fair meetup spots in Berlin. Enter everyone’s locations, pick venue categories, optionally set a meet time, and get places ranked by transit + walking travel time so nobody has a much longer trip than the others.

**Demo:** [https://meet.d3bu7.com](https://meet.d3bu7.com) (password-gated; ask the maintainer if you want access)

## Features

- Shared password gate (no accounts)
- Map pin / address search / GPS for each person
- Multi-select venue categories (cafés, parks, bars, …)
- Optional meet time with opening-hours filter
- Neighborhood clusters of results — pick a cluster to focus the list and map
- Travel-mode selector (public transport / walk / bicycle / car) that drives fair ranking
- Per-venue timings for every mode (transit · walk · bike · car) so you can compare
- Fairness ranking: minimize the worst travel time, then the average
- Per-person transit routes on the map
- Collapsible per-person travel details: walk vs transit split, line changes, and suggested "leave by" times when a meet time is set
- Google Maps preview + directions link per place (inline embed when `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` is set)
- Shareable links: the current people/categories/meet-time setup is encoded into the URL and restored on open

## Stack

- [Next.js](https://nextjs.org/) (App Router) + TypeScript + Tailwind
- [MapLibre GL](https://maplibre.org/) + CARTO/OSM basemap
- [Photon](https://photon.komoot.io/) (geocoding)
- [Overpass](https://overpass-api.de/) (venues)
- [BVG transport.rest](https://v6.bvg.transport.rest/) (public transport + walking legs — free, no API key)
- [OSRM](https://project-osrm.org/) (cycling / driving / walking road routing — free, no API key)

## Setup

```bash
cp .env.example .env.local
# set APP_PASSWORD and SESSION_SECRET
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and log in with `APP_PASSWORD`.

### Environment

| Variable | Required | Description |
| --- | --- | --- |
| `APP_PASSWORD` | yes | Shared login password |
| `SESSION_SECRET` | yes | Long random string for signing the session cookie |
| `OVERPASS_URL` | no | Overpass interpreter override |
| `BVG_API_BASE` | no | Defaults to `https://v6.bvg.transport.rest` |
| `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` | no | Google Maps Embed API key for an inline map preview (restrict to your hostname); without it a plain Google Maps link is shown |

## Docker

```bash
docker build -t meetfriends .
docker run --rm -p 3000:3000 \
  -e APP_PASSWORD=changeme \
  -e SESSION_SECRET=replace-with-a-long-random-secret \
  meetfriends
```

Health check: `GET /api/health`

## Scripts

- `npm run dev` — local server
- `npm test` — unit tests (Berlin bounds, scoring, opening hours)
- `npm run build` / `npm start` — production
- `npm run lint` — ESLint

## Design notes

- Spec: [`docs/superpowers/specs/2026-08-04-meetfriends-design.md`](docs/superpowers/specs/2026-08-04-meetfriends-design.md)
- Plan: [`docs/superpowers/plans/2026-08-04-meetfriends-mvp.md`](docs/superpowers/plans/2026-08-04-meetfriends-mvp.md)

Fairness is **max travel time first**, then average. Places with unknown OSM opening hours are kept when a meet time is set (better to show than hide).

## License

[MIT](LICENSE)
