# GTA VI Leonida Interactive Map (`gta6-map`)

[English](./README.md) · [简体中文](./README.zh-CN.md)

## Overview

`gta6-map` is an unofficial bilingual interactive map for the state of Leonida in Grand Theft Auto VI. It renders community-sourced Z0-Z6 raster tiles and landmarks from gtadb.org. The map sidebar shows the total in the loaded dataset, before any filters; the number may change as the upstream dataset is refreshed.

- **Live Demo**: [https://nomanplay.github.io/gta6-map/](https://nomanplay.github.io/gta6-map/)
- **Repository**: [NoManPlay/gta6-map](https://github.com/NoManPlay/gta6-map)

## Features

- **Automatic Bilingual Localization (`zh` / `en`)**: Detects browser locale via `navigator.languages` and `Intl`, supports `?lang=` and `#lang=` query/hash overrides, and provides an instant `中 / EN` toggle without freezing browser auto-matching.
- **Coordinate Projection & Tile Modes**: Maps `[-16384, +16384]` metric coordinates onto `Leaflet CRS.Simple` with Z0-Z6 tile bounds clamping (zero out-of-bounds 404 requests) plus Day, Night, Contrast, and Custom tile URL modes.
- **Map Index & Vector Blips**: Implements the GTA VI 9+1 Map Index category system and 28 vector SVG radar blips with LOD tiering and proximity stacking.
- **Search & Real-World References**: Full-text search across Chinese names, English names, areas/districts, and Florida reference addresses, with OpenStreetMap reference links in the detail drawer.
- **Cartography Tools & Persistence**: Multi-point distance measurement (with supercar and helicopter ETA estimates), custom pins, metric and Z/Y/X tile debug grids, `localStorage` v3 persistence, and JSON state import/export.

## Tech Stack

- **UI**: `React 19`, `TypeScript 5.8`, `Tailwind CSS v4`, `lucide-react`
- **Mapping**: `Leaflet 1.9` (`L.CRS.Simple`)
- **Build & Test**: `Vite 6`, `Vitest 3`

## Local Development

### Prerequisites

- Node.js 20+ (Node.js 22 recommended)
- Git

### Setup & Run

```bash
# 1. Install dependencies
npm install

# 2. Fetch upstream gtadb.org Z0-Z6 tiles & raw landmarks, then build localized dataset
npm run sync:gtadb && npm run build:data

# 3. Start local development server
npm run dev
```

### Available Scripts

| Script | Command | Description |
| --- | --- | --- |
| `dev` | `npm run dev` | Start Vite development server with HMR |
| `build` | `npm run build` | Run TypeScript project build (`tsc -b`) and bundle production assets into `dist/` |
| `preview` | `npm run preview` | Preview the production build locally |
| `typecheck` | `npm run typecheck` | Run strict TypeScript type checking (`tsc --noEmit`) |
| `test` | `npm test` | Run Vitest unit and dataset validation suites |
| `sync:gtadb` | `npm run sync:gtadb` | Sparse-checkout Z0-Z6 tiles and raw landmarks JSON from `rolux/gtadb.org` |
| `build:data` | `npm run build:data` | Compile `public/data/landmarks-cn.json` from raw data, `blipRules.json`, and `zhTables.json` |
| `tile:info` | `npm run tile:info` | Inspect Z0-Z6 tile counts, disk footprint, and meters-per-pixel stats under `public/tiles/day/` |

### Browser regression tests

`npx playwright install chromium` once, then `npm run test:e2e`. This builds with the GitHub Pages subpath, exercises 320px and 390px Chromium viewports with synthetic data, and blocks external fonts and tiles. It checks search, details, clipboard/prompt fallback, retry, opening the copied link in a fresh context, and conflicting asynchronous copy feedback. The same suite runs on pull requests and main pushes without deploying. It does not test native iPhone Safari or WeChat.

## Project Structure

```text
gta6-map/
├── public/
│   ├── tiles/day/          # Community-sourced gtadb.org Z0-Z6 raster tiles ({z}/{z},{y},{x}.jpg, 2 px/m)
│   └── data/               # Raw gtadb.org landmarks JSON and compiled landmarks-cn.json
├── src/
│   ├── types/              # Shared geometry, locale, 9+1 category, 28 blip, and storage contracts
│   ├── i18n/               # Simplified Chinese / English dictionaries, locale detection, and formatters
│   ├── utils/              # [-16384, +16384] CRS projection, Z0-Z6 bounds, measurement, URL hash codec
│   ├── data/               # blipRules.json, zhTables.json, categories, landmark loader, and search
│   ├── tiles/              # Bounds-clamped day/custom tile layers and metric/Z-Y-X debug grid overlay
│   ├── hooks/              # Central map state, locale sync, URL hash sync, and localStorage v3 persistence
│   ├── components/         # MapCanvas, 28 SVG blips, Sidebar/SidebarTabs, controls, drawer, and telemetry bar
│   └── styles/             # Design tokens and responsive map layout CSS
└── scripts/                # Upstream tile/data sync, landmark compilation, and tile statistics scripts
```

## Configuration & GitHub Pages Deployment

### Environment Variables

See [.env.example](./.env.example) for template defaults. In GitHub Actions, configure these under **Settings -> Secrets and variables -> Actions -> Variables**.

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_BASE_PATH` | `/` | Deployment base path. Keep `/` for local development or custom domains; use `/<repo>/` (for example `/gta6-map/`) for GitHub Pages project sites. |
| `VITE_TILE_BASE_URL` | *(empty)* | Optional external tile CDN root URL pointing to the `day` tile directory without a trailing slash (for example `https://tiles.example.com/day`). Falls back to bundled `public/tiles/day` when unset. |

### GitHub Pages Deployment

Deployment is automated via [.github/workflows/deploy-pages.yml](./.github/workflows/deploy-pages.yml):

1. Push your repository to the `main` branch on GitHub.
2. Open **Settings -> Pages -> Build and deployment -> Source** and select **GitHub Actions**.
3. Open the **Actions** tab to monitor `Deploy to GitHub Pages`. The workflow runs `sync:gtadb`, `build:data`, `typecheck`, `test`, and `build` automatically on pushes to `main`, manual `workflow_dispatch` runs, and a weekly schedule every Monday at 04:00 UTC.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `/` | Expand the sidebar and focus the landmark search input |
| `Esc` | Close the landmark detail drawer or exit the active tool (Measure / Custom Pin) |
| `G` | Toggle the metric coordinate grid overlay |

## Contributing Translations

1. **Landmark, Area, and District Translations**: Edit [src/data/zhTables.json](./src/data/zhTables.json), then rebuild and verify the dataset:

```bash
npm run build:data && npm test
```

2. **UI Copy (`zh` / `en`)**: Edit [src/i18n/zh.ts](./src/i18n/zh.ts) and [src/i18n/en.ts](./src/i18n/en.ts), then verify types and locale symmetry tests:

```bash
npm run typecheck && npm test
```

## License & Attribution

- **Source Code & Documentation**: Licensed under the [MIT License](./LICENSE).
- **Map Tiles & Raw Landmark Data**: Files under `public/tiles/` and `public/data/` are sourced from [gtadb.org](https://map.gtadb.org) and licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)** (`gtadb.org and all contributors`). See [public/tiles/LICENSE-DATA.txt](./public/tiles/LICENSE-DATA.txt) for full terms.
- **Disclaimer**: This is an unofficial, community-maintained open-source project and is not affiliated with, endorsed by, or sponsored by Rockstar Games or Take-Two Interactive. Grand Theft Auto, GTA VI, Vice City, and Leonida are trademarks of their respective owners.
