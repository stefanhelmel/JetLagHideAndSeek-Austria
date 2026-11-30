# Jet Lag: The Game — Hide & Seek (Vienna & Austria Metric Edition)

An Austria & Vienna-focused fork of [taibeled/JetLagHideAndSeek](https://github.com/taibeled/JetLagHideAndSeek) engineered for **100% fidelity with the Official Metric Edition Rulebook** and effortless group play across **Vienna (23 Gemeindebezirke)** and **all of Austria (9 Bundesländer & 117 Politische Bezirke)**.

## Official Metric Rules & Features Integrated

- **Full Official Metric Rulebook (`S` / `M` / `L`):**
  - **Small (`S`):** 30 min hiding period · 500 m hiding zone · 10 min photo limit · 10 min Move · Time Bonuses `+2/+4/+6/+8/+12 min` · Tentacles locked.
  - **Medium (`M`):** 60 min hiding period · 500 m hiding zone · 10 min photo limit · 20 min Move · Time Bonuses `+3/+6/+9/+12/+18 min`.
  - **Large (`L`):** 180 min hiding period · 1 km hiding zone · 20 min photo limit · 60 min Move · Time Bonuses `+5/+10/+15/+20/+30 min`.
- **Complete 80-Question Investigation Book:**
  - All **6 categories** (20 Matching, 20 Measuring, 10 Metric Radars `500m`–`160km` + `Choose`, 4 Thermometers `1/5/15/75 km`, 18 Photos, 8 Tentacles `2km`/`25km`), plus optional Vienna/Austria extras (*U-Bahn Station*, *Billa/Spar/Hofer*).
  - Enforces **1 pending question at a time**, automatic **5 / 10 / 20 min** response deadlines (pauses hiding clock & forfeits cards if missed), and **2×/3× separate re-ask draw escalation**.
- **Official 100-Card Hider Deck (Digital or Physical Cards):**
  - Exact 100-card distribution: **55 Time Bonuses**, **21 Powerups** (*Veto*, *Randomize*, *Duplicate*, *Move*, *Discard 1 Draw 2*, *Discard 2 Draw 3*, *Draw 1 Expand Hand +1*), and **24 Curses** with official Metric casting costs, mutual exclusion for blocking curses, Endgame restrictions, and **Physical Cards** mode.
- **Offline Vienna & Austria Boundaries, Transit & Zero-Trust Live Rooms:**
  - Bundled **23 Wiener Gemeindebezirke** (`vienna-district`), **Wiener Linien U1–U6 lines & 99 U-Bahn stations**, **793 Austrian ÖBB / S-Bahn / WESTbahn stations**, **9 Bundesländer**, and **117 Politische Bezirke** + `basemap.at` tile layer.
  - Hider **Anchor Transit Station Picker** centers the 500 m / 1 km Hiding Zone on your chosen station and auto-answers station name length, first letter, U-Bahn/rail distance, and U-Bahn line questions completely offline.
  - End-to-end AES-256-GCM encrypted Live Rooms (Room Code + QR + WhatsApp invite): Hider coordinates, Anchor Station, and hand **never leave the Hider's device**; auto-evaluated True/False answers & compressed Photo replies sync cleanly back to Seekers.
- **Digital Rulebook, 80-Question Book, 24-Curse Deck Reference & User Manual (Offline PWA):**
  - Built-in documentation routes: `/manual`, `/rules`, `/rules/questions`, and `/rules/curses`.
- **3-Team Rotation, Hiding Period Lockout & Live Event Alerts:**
  - Built-in **3-Team (up to 6) Hider/Seeker roster** with random Hider order shuffling, per-device team binding, automatic **Hiding Period countdown** (locks Seeker questions until `00:00` and auto-starts the seeking clock), and best-single-run leaderboard.
  - High-visibility **Live Event Alert Banners + Web Audio chime + vibration** for *Curses*, *Veto*, *Randomize*, *Move*, incoming Questions, Answers, and Phase changes.
- **Built-in 2× d6 Dice Roller & Offline Rules Lookup.**

## Live Hosting (GitHub Pages)

This repository includes `.github/workflows/deploy.yml` configured with `BASE_PATH=/JetLagHideAndSeek-Austria/`. Enable **Settings → Pages → Source: GitHub Actions** to publish the app + offline PWA automatically on every push to `main`.

## Development

Requirements: Node.js `>=20` and `npm`.

```bash
npm install --legacy-peer-deps
npm run dev
```

Run tests and production build:

```bash
npm test -- --run
npm run build
```

## Attribution & Data Licenses

- Upstream map engine & 48+ Hide & Seek questions: [taibeled/JetLagHideAndSeek](https://github.com/taibeled/JetLagHideAndSeek) (MIT License)
- Vienna District Boundaries (`BEZIRKSGRENZEOGD`) & Wiener Linien U-Bahn Data (`OEFFLINIENOGD`, `UBAHNHALTOGD`): Stadt Wien – data.wien.gv.at (CC BY 4.0)
- Austrian Railway Stations: [trainline-eu/stations](https://github.com/trainline-eu/stations) (ODbL)
- Austrian Bundesländer & Politische Bezirke GeoJSON: [ginseng666/GeoJSON-TopoJSON-Austria](https://github.com/ginseng666/GeoJSON-TopoJSON-Austria) / Statistik Austria
- Austrian basemap tiles: [basemap.at](https://basemap.at)
