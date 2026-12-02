# TripAura

**Day-by-day trip plans for any city in the world, built from free open map data.**

[Open the app](https://trip-aura-cr.vercel.app/) · [Releases](https://github.com/ranjanvrma/trip-aura/releases)

![CI](https://github.com/ranjanvrma/trip-aura/actions/workflows/ci.yml/badge.svg)
![Latest release](https://img.shields.io/github/v/tag/ranjanvrma/trip-aura?label=version&sort=semver)

Give it a city and where you're staying, plus your dates, budget, interests, diet, transport and pace, or describe the trip in one sentence. It plans every day: sights in an order that saves walking, with opening hours respected; meals that fit your diet; breaks; a transport leg for every move; and a budget that keeps real prices apart from estimates.

> **Working on this repo (human or AI)?** Read [HANDOFF.md](HANDOFF.md) first: it has the current state, decisions and next steps, and must be updated in every commit. Then read [CLAUDE.md](CLAUDE.md), the working guide: folder map, commands, coding and design rules, known pitfalls, and the checklist to run before calling a task done.

## What it does

- **Any city, no API key.** Places come from Overture Maps, Wikidata, OpenStreetMap and Wikivoyage, loaded on demand and cached for 30 days. Over 34,000 cities resolve from an offline index.
- **Plans that hold together.** Every place gets a 0 to 5 fit score with reasons. Each day starts from its strongest sight and the stops are reordered to cut travel (a route search over the day's places and travel times, then 2-opt), with meals, breaks and opening hours fitted in.
- **Your kind of trip.** Choose how to spend the budget: lowest cost (cheaper meals, free sights, walking and transit), mid-range, or premium (better restaurants, faster rides). The budget stays the ceiling either way.
- **Food that fits.** Vegetarian, vegan, Jain, eggetarian and non-veg filters, and local dishes only when reviews or a travel guide back them up.
- **How well known, for free.** Each sight shows Landmark, Popular or Known, from how many people read its Wikipedia article in a month and whether Wikivoyage's city guide lists it. Both are saved with the city's data (no call per plan, no key), drive which sights are chosen, and stay apart from the fit score.
- **Real places, not map noise.** Using free open data only, the planner prefers places that Wikidata, Wikipedia or two independent map sources know; at most one small neighbourhood park a day; it drops shops, junctions, rentals and offices that map data files as sights or cafes, and keeps bars and meat places away from vegetarian, Jain and vegan travellers.
- **Photos and directions, free.** Point at a place to see its photo from Wikimedia Commons (for places Wikidata knows), and every stop has a Directions link that opens Google Maps with no key.
- **Honest numbers.** Every rating and price says where it came from, estimates are labelled, and the fit score never uses outside ratings.
- **Any currency, local one first.** Plan in any of 150 currencies. Pick a city and the form offers the one used there (EUR for Lisbon, PKR for Karachi). A separate side-panel converter turns a budget in your currency into the destination currency as you type; apply it to the trip budget with one click. It shows the reference-rate source and date: ECB where available, ExchangeRate-API otherwise. Rates are refreshed by those services daily and cached for up to 12 hours, so bank and card rates may differ.
- **Type it instead.** A one-sentence description fills in the whole form; city and interest matching handle typos.
- **Try a different start.** The free-text planner offers rotating trip examples, and a saved itinerary can be edited and rebuilt without starting over. The new plan replaces the old one only after it is ready, with a short Undo option.
- **Your must-sees, always in.** Name up to ten places you don't want to miss, or tap them on a map. Each one is fitted into a day when it is open, spread over the trip, and the plan says plainly if one could not fit.
- **Finds your hotel.** The hotel search stays in your destination and matches a word anywhere in a name, so "inn" finds Holiday Inn and Golden Inn, with places to stay listed first. Or skip the search: pick the spot on a map of the city, and every day starts from exactly there.
- **Made to be used.** A line-art compass and paper-plane mark; a 3D globe with every country outlined, lit where it is daytime right now, that turns to your destination; a planner that asks one question at a time while a boarding pass fills in beside it; and, on the home page, the four steps of planning with a working demo of the route ordering. Each plan opens as a ticket with a ribbon of how every day is spent and charts of where the budget goes.
- **A little more resilient.** Larger API responses are compressed, public lookups can be revalidated instead of downloaded again, and transient network failures get a retry. Request IDs help trace errors, while trip plans and address searches are kept out of shared caches.
- **Take it with you.** Download any plan as a PDF: a cover with the totals and budget, a page per day with times, stops, rides and costs, then food, notes and sources.
- **No account.** Plans are saved in your browser on this device. They do not sync, and clearing site data removes them.

## Architecture

```mermaid
flowchart LR
  U([User]) --> FE["Frontend<br/>React + Vite + TS"]
  FE -- HTTPS / JSON --> API["Backend API<br/>FastAPI"]
  API --> DB[("SQLite / Postgres<br/>city cache")]
  FE --> STORE[("Browser local storage<br/>saved itineraries")]
  API --> NLP["NLP / DL<br/>city index, parser,<br/>embeddings, sentiment"]
  API -- "new city: all sources in parallel" --> SRC
  subgraph SRC [Open data, no keys]
    OV[Overture Maps<br/>DuckDB over S3]
    WD[Wikidata]
    OSM[OpenStreetMap<br/>Overpass]
    WV[Wikivoyage]
  end
  API -. optional .-> G[Google Places<br/>ratings]
```

**How a trip request flows:**
1. **Understand.** The form, or the NLP parser for a typed description, gives the city, dates, budget and preferences. The city resolves from an offline index of about 34k cities.
2. **Load the city.**
   - **First visit:** Overture, Wikidata, OpenStreetMap and Wikivoyage are fetched **in parallel** and merged into one list of places, cached in Postgres for 30 days. The plan is built as soon as the first three are in, usually 10 to 20 s; OpenStreetMap (opening hours, fees, diet tags) gets a few seconds' grace, and if it answers later it is merged into the cached city in the background.
   - **Later visits:** read from the cache in about 1–2 s.
3. **Score.**
   - Every place gets a 0–5 suitability score: interests 30%, budget 20%, distance 20%, transport 10%, time 10%, pace 10%.
   - Typo correction and semantic embeddings help match custom interests.
4. **Schedule.**
   - Each day is built around its best sight, ordered to minimise travel, checked against opening hours, and given meals near each stop.
   - Each stop then gets a transport leg with alternatives.
5. **Cost and explain.** Fares, meals and fees come from a country price index plus currency conversion. Estimates and verified amounts are kept apart, and over-budget plans get savings suggestions.

**Network behavior:** the API returns a request ID and timing header so a server error can be traced without logging the text a traveller entered. Public form choices, exchange-rate quotes, city suggestions and status use cache headers and ETags; trip plans and address searches are marked `no-store`. Larger responses use gzip. The browser retries temporary GET failures and shares identical GETs already in progress; outbound open-data requests reuse connections, retry selected temporary failures and briefly pause a host after repeated failures.

| Folder | What lives there |
|---|---|
| `backend/app/engines/` | Pure planning logic: itinerary, scoring, food, transport, budget, costs |
| `backend/app/providers/` | Data sources behind one interface: `open/` (worldwide), `google/` (optional), `mock/` (Jaipur demo) |
| `backend/app/nlp/` | City index, trip-text parser, interests, embeddings, sentiment |
| `backend/app/services/` | Orchestration (`itinerary_service.py`), FX, Google enrichment |
| `backend/app/routers/` | REST API |
| `frontend/src/pages/` | Planner (home), trip, saved trips, legal, 404 |
| `frontend/src/components/` | `home/` (departure board, how-a-plan-is-made section with the route demo), `planner/` (five-step planner, boarding pass, map picker for the stay and must-see places, describe box, progress), `trip/` (ticket, day cards, ribbon, budget, places, PDF layout), `globe/` (three.js Earth), `map/`, `layout/`, `ui/` (dropdown, stepper, sheet...), `art/` |
| `frontend/src/lib/` | Saved trips in local storage, data cache, toasts, page titles, motion helpers |
| `.github/` | CI (tests + build), Dependabot, PR template |

**Tech stack:**

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, three.js (globe), Leaflet or Google Maps, Motion, GSAP |
| Backend | FastAPI, Pydantic, SQLAlchemy |
| Data | DuckDB, Overture Maps, Wikidata, OpenStreetMap, Wikivoyage, GeoNames |
| NLP / ML | rapidfuzz, fastembed (ONNX `bge-small-en-v1.5`) |
| Infrastructure | SQLite locally, Postgres in production for city cache; browser local storage for saved itineraries; Vercel + Azure deployment |

## Quick start

```bash
cd backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt  # macOS: .venv/bin/python -m pip
cp .env.example .env
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
```

In a second terminal, from the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>, pick a city (e.g. "Lisbon") and a hotel, then generate. API docs are at <http://127.0.0.1:8000/docs>.

**Tests:**
- Backend: `cd backend && .venv/Scripts/python -m pytest -q` (230 tests, fully offline)
- Frontend: `cd frontend && npm run build`

## Configuration

Everything works without keys. The main settings, set in `backend/.env` (full list in `backend/app/core/config.py`):

| Variable | Default | Purpose |
|---|---|---|
| `DATA_MODE` | `open` | `open` (worldwide), `live` (Google only), `mock` (Jaipur demo for tests) |
| `DATABASE_URL` | local SQLite | Postgres URL in production (Neon `postgres://...` works as-is) |
| `CORS_ORIGINS` | localhost | Frontend URL(s) allowed to call the API |
| `OPEN_USER_AGENT` | project URL | Must contain a contact URL, otherwise Wikimedia returns 403 |
| `GOOGLE_MAPS_API_KEY` | empty | Optional: adds Google ratings to planned places |
| `SEMANTIC_ENABLED` | `true` | Local embedding model for semantic matching |
| `APP_ENV` | `development` | `production` turns off API docs by default |

Frontend: leave `VITE_API_BASE_URL` empty and use the Vite `/api` proxy locally. In production, Vercel rewrites `/api/*` to Azure. No email provider, account, or sign-in configuration is needed. Saved itineraries are kept in browser local storage on the current device.

## Project status

**The public app is deployed.** The [TripAura website](https://trip-aura-cr.vercel.app/) is hosted on Vercel, and its backend runs on Azure Container Apps. Website-to-API connectivity and CORS were last confirmed on 2026-11-10. That check covered backend image `c55f12c`; the latest repository revision may require a separate deployment check. Backend changes on `main` trigger the Azure deployment workflow when its GitHub Actions configuration is enabled.

The planner and API are live. Itineraries are generated by the backend and saved only in the user's browser. Google Maps enrichment is optional and is not configured; the app uses open data by default.

See [HANDOFF.md](HANDOFF.md#8-deployment-status) for deployment details and outstanding follow-up work.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/trips/preview` | Generate an itinerary without saving it on the server |
| GET | `/api/geo/cities?q=` · `/api/geo/addresses?q=&lat=&lng=&city=` | City and hotel autocomplete |
| GET | `/api/geo/reverse?lat=&lng=` | The nearest address to a point picked on the map |
| POST | `/api/nlp/parse-trip` | Free-text description → form fields |
| GET | `/api/meta/options` | Planner choices: interests, food, pace, style, transport and currencies |
| GET | `/api/meta/exchange-rate?from=INR&to=EUR` | Supported currency quote with source and rate date |
| GET | `/api/meta/status` · `/api/health` | Configuration status · health check |
| POST | `/api/routes/compare` | Compare transport options between two points |

## Contributing

1. **Catch up, before every task:** read [UPDATES.txt](UPDATES.txt) (the owner's backlog), fetch and review the latest changes, read [HANDOFF.md](HANDOFF.md) (section 0 is the routine every AI agent follows), and skim `git log --oneline -15`.
2. **One-time setup per clone:** `git config core.hooksPath .githooks`. This hook blocks commits that don't update `HANDOFF.md`; for trivial commits, bypass with `SKIP_HANDOFF=1 git commit ...`.
3. **Commit locally:** every change updates `HANDOFF.md` (status, decisions, change log). Never commit secrets. Do not push; push the commits yourself when ready.
4. **GitHub credit:** commit with the email on your GitHub account so you appear in Contributors.

## Authors

- **Ranjan Verma**: [GitHub](https://github.com/ranjanvrma) · [LinkedIn](https://www.linkedin.com/in/ranjan-vrma/)
- **Chinmay Dahiya**: [GitHub](https://github.com/dahiyachinmay15) · [LinkedIn](https://www.linkedin.com/in/chinmaydahiya/)

Data © OpenStreetMap contributors (ODbL), Overture Maps Foundation, Wikidata (CC0), Wikivoyage (CC BY-SA), GeoNames (CC BY). Every itinerary lists its sources. The globe's land and borders are Natural Earth (public domain).
