# AGENTS.md — Jet Lag: Hide & Seek (Vienna & Austria Edition)

Shared instructions for all coding agents (Google Antigravity, Claude Code, and others) working in this repository.

---

## 1. Non-Negotiable Invariants

1. **Zero-Trust Hider Privacy:** Never transmit, serialize, or log Hider private state (`hiderMode`, `hiderAnchorStation`, `hiderDeckState` hand/deck/discard, or any `privateDetails*` field) in MQTT room messages (`src/lib/room.ts`), retained `${topic}/state` snapshots, or shareable URLs. All Hider question evaluation runs locally on the Hider's device; outgoing state must pass through `sanitizeStateForBroadcast()`.
2. **Official Metric Edition Rule Fidelity:** Keep `S` / `M` / `L` rules faithful to the Official Metric Edition Rulebook across `src/lib/rules.ts`, `src/lib/deck.ts`, and `src/lib/game-session.ts`:
   - Hiding periods: `30 / 60 / 180 min`; Hiding zones: `500 m / 500 m / 1 km`; Photo limits: `10 / 10 / 20 min`; Move: `10 / 20 / 60 min`.
   - 80-question catalog, 1 pending question at a time, 2x/3x separate re-ask draw escalation, and exact 100-card deck split (55 Time Bonuses, 21 Powerups, 24 Curses).
3. **Locked Room Mode:** Once connected to a Live Room, Region (`vienna` or `austria`) and Game Size (`small`, `medium`, `large`) are locked for that session and synchronized via `GameSessionState`.
4. **GitHub Pages Base Path & Offline PWA Safety:** Production deploys under `BASE_PATH=/JetLagHideAndSeek-Austria/`. Never hardcode root-relative `/data/...` paths; always resolve static files via `getAssetUrl()` (`src/lib/austria-data.ts`) or `import.meta.env.BASE_URL`.
5. **Licensed Geospatial Datasets:** Treat `public/data/*.geojson` and `public/coastline50.geojson` as generated/licensed data (Stadt Wien CC BY 4.0, trainline-eu ODbL, Statistik Austria). Do not hand-edit GeoJSON coordinates; refresh transit files only via `scripts/fetch-transit-data.mjs`.
6. **Cross-Platform / Windows Safety:** Do not create symlinks. Preserve `LF` line endings (`.prettierrc`).

---

## 2. Project Overview & Tech Stack

- **Purpose:** Vienna & Austria Metric Edition fork of `taibeled/JetLagHideAndSeek` — an interactive Hide & Seek map, automatic True/False evaluator, encrypted Live Room sync, 3-team rotation/timer tracker, 100-card Hider deck, and offline rulebook/manual PWA.
- **Core Stack:** Astro 5 (static output + `@vite-pwa/astro`), React 19, TypeScript 5.7 (`astro/tsconfigs/strict`), Tailwind CSS 3 + Radix UI, Nanostores (`@nanostores/persistent`, `@nanostores/react`).
- **Geospatial & Realtime:** Leaflet + `react-leaflet`, `@turf/turf`, `@arcgis/core`, `d3-geo-voronoi`, `osmtogeojson`, `zod`, and `mqtt` over WebSockets with Web Crypto API AES-256-GCM encryption.
- **Runtime & Deployment:** Node.js `>=20` (CI uses Node 22 with `npm ci --legacy-peer-deps`). Deployed automatically to GitHub Pages via `.github/workflows/deploy.yml` on pushes to `main`.

---

## 3. Verified Commands

All commands below are verified directly from `package.json`, `.github/workflows/deploy.yml`, and `scripts/`.

- **Install dependencies** (`--legacy-peer-deps` is required for React 19 peer dependencies):
  - Local: `npm install --legacy-peer-deps`
  - Clean CI install: `npm ci --legacy-peer-deps`
- **Start local dev server:**
  - `npm run dev`
- **Run unit tests (Vitest):**
  - Watch mode: `npm test`
  - Single run (CI / verification): `npm test -- --run`
- **Build production bundle (Astro + PWA):**
  - Local root base path: `npm run build`
  - GitHub Pages base path (POSIX): `BASE_PATH=/JetLagHideAndSeek-Austria/ ASTRO_TELEMETRY_DISABLED=1 npm run build`
  - GitHub Pages base path (PowerShell): `$env:BASE_PATH="/JetLagHideAndSeek-Austria/"; $env:ASTRO_TELEMETRY_DISABLED="1"; npm run build`
- **Preview production build:**
  - `npm run preview`
- **Lint & format:**
  - Auto-fix & rewrite files (`eslint --fix src && prettier . --write`): `npm run lint`
  - Check-only lint: `npx eslint src`
  - Check-only format: `npx prettier --check .`
- **Typecheck note:** There is no `typecheck` script in `package.json`. Running `npx tsc --noEmit` currently reports 6 pre-existing errors in upstream `src/maps/` and `tests/game-session.test.ts`; do not introduce new type errors in modified files.
- **Refresh bundled transit GeoJSON (optional, requires network):**
  - `node scripts/fetch-transit-data.mjs`

---

## 4. Repository Map

- `src/pages/` — Astro routes: `index.astro` (main map app), `manual.astro`, `rules/index.astro`, `rules/questions.astro`, `rules/curses.astro`.
- `src/components/` — Interactive React UI (`Map.tsx`, `GameHud.tsx`, `LiveRoomModal.tsx`, `GameControlModal.tsx`, `InvestigationBookModal.tsx`, `HiderDeckModal.tsx`, `RulesDiceModal.tsx`, `TutorialDialog.tsx`, `OptionDrawers.tsx`, `QuestionSidebar.tsx`, `cards/`, `ui/`).
- `src/lib/` — Application state and domain logic:
  - `context.ts` — persistent UI, map, role, team, and Hider stores
  - `game-session.ts` — teams, phases, synchronized timers, curses, scoring, rotation
  - `room.ts` — AES-256-GCM MQTT room manager, retained snapshots, sync handlers
  - `rules.ts` — `S`/`M`/`L` rules and 80-question catalog
  - `deck.ts` — 100-card official Hider deck and time-bonus calculation
  - `austria-data.ts` — bundled Vienna/Austria GeoJSON loader & station search
  - `alerts.ts`, `i18n.ts` (DE/EN translations), `utils.ts`
- `src/maps/` — Geospatial engine: `schema.ts` (Zod schemas), `evaluate.ts` (private Hider True/False evaluation), `questions/` (`radius`, `thermometer`, `matching`, `measuring`, `tentacles`), `geo-utils/`, `api/` (Overpass, geocode, cache).
- `public/data/` — Offline GeoJSON boundaries & transit lines/stations for Vienna and Austria.
- `tests/` — Vitest test suites covering game sessions, rules/deck, Austria/transit data, geospatial operators, importers, and compression.
- `scripts/` — Data-generation scripts (`fetch-transit-data.mjs`).
- `docs/` — Shareable user documentation (`FREUNDE_GUIDE.md`).
- `.github/workflows/deploy.yml` — GitHub Pages build & deployment workflow.

---

## 5. Coding Conventions & Definition of Done

- **Imports & Aliases:** Use the `"@/*"` path alias (mapped to `src/*` in `tsconfig.json`) rather than parent relative imports — enforced by `eslint-plugin-import-alias` (`relativeDepth: 0`). Keep imports and exports sorted (`eslint-plugin-simple-import-sort`).
- **Formatting:** 4-space indentation, double quotes, LF line endings (`.prettierrc`). Prefer check-only `npx eslint src` / `npx prettier --check .` before running mutating `npm run lint`.
- **Bilingual UI:** All user-facing strings must support both German (`de`) and English (`en`) via `useI18n()` / `getTranslations()` in `src/lib/i18n.ts`.
- **Sync & Validation:** Every room-mutating update must bump `sessionUpdatedAt`, guard sends while offline/reconnecting via `ensureOnlineOrWarn()`, and parse untrusted room or imported question payloads with Zod schemas from `src/maps/schema.ts`.
- **Definition of Done:**
  1. `npm test -- --run` passes completely (add or update tests in `tests/` for any logic, rule, or sync changes).
  2. Production build succeeds with `BASE_PATH=/JetLagHideAndSeek-Austria/` and `ASTRO_TELEMETRY_DISABLED=1`.
  3. Zero Hider private fields leaked in room broadcasts or retained snapshots.
  4. Touched files pass `npx eslint` on modified paths and preserve existing formatting.

---

## 6. Multi-Agent Handoff Protocol

- **No Simultaneous Edits on One Tree:** Never edit the same working tree concurrently with another agent. For parallel work, always isolate each agent in its own Git worktree (`claude --worktree <name>` or Antigravity Worktree Mode).
- **Checkpoint Before Switching:** Suggest or create a clean Git checkpoint commit before switching agents on the same branch.
- **Writing `HANDOFF.md`:** When asked to hand off or before stopping mid-feature, write a concise 10–15 line `HANDOFF.md` at the repo root (gitignored) covering:
  - Current branch and latest commit SHA
  - Files changed (and whether uncommitted)
  - Latest test and build status
  - Open blockers or unresolved questions
  - The exact next concrete step
- **Resuming Work:** At the start of any resumed session, check `HANDOFF.md` (if present) alongside `git status` and `git diff`. Remove or overwrite stale `HANDOFF.md` notes once the handed-off task is completed.
