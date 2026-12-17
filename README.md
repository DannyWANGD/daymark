<div align="center">

<img src="./build/icon.png" alt="Daymark Emblem" width="76" height="76" />

# Daymark

**Quiet markers of a life in motion.**

*A 100% local-first, pure-English hourly life archive for Windows — crafted with Swiss-editorial calm, offline typography, and zero-guilt reflection.*

<p>
  <a href="https://github.com/DannyWANGD/daymark/releases">
    <img src="https://img.shields.io/github/v/release/DannyWANGD/daymark?include_prereleases&style=flat-square&color=B85D3B&label=Download" alt="Latest Release" />
  </a>
  <a href="https://github.com/DannyWANGD/daymark/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/DannyWANGD/daymark/ci.yml?style=flat-square&color=5C7C66&label=CI" alt="CI Status" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-4F6D8A?style=flat-square" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows%20x64-7C6482?style=flat-square" alt="Windows x64" />
  <img src="https://img.shields.io/badge/Storage-100%25%20Local%20JSON-A8884E?style=flat-square" alt="100% Local JSON" />
</p>

<p>
  <strong>English</strong> ·
  <a href="./README_zh.md">简体中文</a> ·
  <a href="./docs/GUIDE_zh.md">📘 中文内测与使用指南 (Quick Start)</a> ·
  <a href="https://github.com/DannyWANGD/daymark/releases">⬇️ Download Portable .exe</a>
</p>

</div>

---

<p align="center">
  <img src="./docs/assets/today-alabaster.png" alt="Daymark Today — Alabaster Light Theme" width="100%" />
</p>

<p align="center">
  <sub><strong>Alabaster (Light)</strong> — Focused Single-Day <code>Plan Blueprint | Actual Trace</code> 24-Hour Canvas, adaptive multi-line Field Notes, and 3-tab <code>Stream | AI Plan | Inspector</code> workspace.</sub>
</p>

<p align="center">
  <img src="./docs/assets/today-warm-dusk.png" alt="Daymark Today — Warm Dusk Dark Theme" width="100%" />
</p>

<p align="center">
  <sub><strong>Warm Dusk (Dark)</strong> — Lifted warm charcoal (<code>#1D1C1A</code>) and parchment ink engineered for zero eye fatigue at night.</sub>
</p>

---

## Why Daymark?

Most time trackers feel like corporate surveillance—filled with red streak warnings, cluttered charts, and subscription lock-in.

Inspired by **FluxTime 3.0**'s effortless interstitial logging and biologist **Alexander Lyubishchev**'s 56-year time ledger, **Daymark** takes the opposite path:

- **Dignity over guilt** — Every hour you record is simply a quiet mark on the tapestry of your life. Designed to help you notice gentle forward motion and rebuild steadiness without pressure.
- **100% Local-First & Plain Files** — Every day lives as a clean, human-readable JSON file (`days/YYYY/MM/YYYY-MM-DD.json`) inside a folder you own. Zero cloud, zero accounts, zero telemetry. Put the folder in OneDrive, iCloud, or Syncthing if you want effortless sync.
- **Offline Editorial Craft** — Bundled offline typography (**Editorial Journal**: *Newsreader* + *Manrope* + *IBM Plex Mono*, plus *Geometric Studio* and *Precision Swiss* switchable in one click) with crisp CJK fallback and tabular horological numerals.
- **Work-Alongside Speed** — Built for capturing the moment you *begin* working—via system-wide **`Alt+Shift+Space`** Quick Trace, 1-click Horizon starters, live inline notes, `-15m` forgot-to-stop recovery, and Windows System Tray controls.

---

## Visual Tour

### 1. Three-Tier `Chronicle` — Week, Month (`30×24h`) & Year Atlas

Zoom naturally across your life without squinting at microscopic bars: **Week (`7×24h`)**, **Month (`30×24h` wide daily ribbons)**, **Year Atlas (12 monthly calendar heatmaps + stacked monthly rhythm)**, **Visual Memory Gallery**, full-text search, and *On This Day* echoes.

<p align="center">
  <img src="./docs/assets/chronicle-month.png" alt="Daymark Chronicle — Month 30x24h Matrix" width="100%" />
</p>

### 2. Editorial `Review & Reflection Studio` — Separated Daily, Weekly & Monthly Archives

Daily journals, Weekly resets, and Monthly monographs are **strictly separated** into their own searchable two-pane archival libraries. Connect an optional **DeepSeek / Ollama / OpenAI / Gemini** key (BYOK, dormant by default) for warm, non-repetitive reviews paired with **Divergent Sparks**—historical curiosities, true biographical vignettes, essays, books, and fresh mental models.

<p align="center">
  <img src="./docs/assets/review-studio.png" alt="Daymark Review & Reflection Studio" width="100%" />
</p>

---

## Feature Highlights

| Area | What’s Inside |
| :--- | :--- |
| **Today Canvas** | Focused single-day **`Plan Blueprint \| Actual Trace`** 24-hour timeline (`Plan` column visible by default with resizable divider), tactile **`▶ Start`** buttons on every Plan block to begin live recording right now, adaptive multi-line **Field Notes** inside blocks, hover gap quick-fill, magnetic edge snapping, inline double-click rename, right-click Category & Sub-Category switcher, `Alt+Drag` duplicate, `Delete` + Undo toast, and `Ctrl+V` local photo paste. |
| **Work-Alongside Capture** | Right-hand **`Stream \| AI Plan \| Inspector`** tabs, `Up Next · From Plan` 1-click starters, global floating **`Quick Trace` (`Alt+Shift+Space`)**, inline live notes while active, `-15m` forgot-to-stop button, persistent active timer in Titlebar & Windows System Tray, automatic midnight rollover, and collapsible sidebar icon rail (`[`). |
| **Curated Research & Life Taxonomy** | Thoughtful 6-pillar default (`Research & Lab`, `Study & Reading`, `Rest & Recharge`, `Experiences & Outings`, `Unwind & Culture`, `Life & Admin`) with granular sub-categories, **Daily Anchors**, and sub-category-bound **Horizons** goals. |
| **Telemetry & Export** | Automatic **Circadian Energy Curve** (zero manual scoring), **30-Day 7-Day Moving Average** trendline, local **`.ics` Calendar Overlay**, and 1-click **Printable Keepsake Monograph (HTML → PDF)**, **Markdown (`.md`)**, and **CSV (`.csv`)** export. |
| **Opt-in AI & Open MCP** | 100% opt-in **DeepSeek** / Ollama / OpenAI / Gemini over system-proxy-aware networking (`AI Backfill`, `Plan My Day`, `Daily / Weekly / Monthly Reviews`, `Ask Archive`), plus a built-in stdio **`daymark-mcp`** server with live `fs.watch` UI sync. |

---

## Download & Quick Start (Windows)

1. Download **`Daymark-1.5.0-portable.exe`** from [**GitHub Releases**](https://github.com/DannyWANGD/daymark/releases).
2. Double-click to run — no installer needed.
   > **Note on Windows SmartScreen**: Because this open-source beta is unsigned, Windows Defender may show *"Windows protected your PC"* on first launch. Click **`More info`** → **`Run anyway`**.
3. Choose a local folder for your **Vault** (e.g. `Documents\DaymarkVault`) and click **`Explore with 14-Day Sample`** to tour the interface—or **`Start Blank Archive`** to begin right away.
4. Press **`?`** anywhere inside Daymark for the built-in Quick Guide & Keyboard Mastery sheet.

> 🇨🇳 Looking for a step-by-step Chinese walkthrough (including DeepSeek setup & beta tips)? Read [**docs/GUIDE_zh.md**](./docs/GUIDE_zh.md).

---

## Local Vault Structure (100% Transparent Files)

Your archive belongs entirely to you—standard UTF-8 JSON files with crash-safe atomic writes (`write .tmp → rename`) and an in-memory index cache for multi-year speed:

```text
DaymarkVault/
├── config/
│   ├── categories.json       # Pillars, mineral pigments, icons & sub-categories
│   ├── anchors.json          # Recurring daily anchors (Sleep, Meals, Nap, Walk)
│   ├── goals.json            # Sub-category-bound Horizons
│   ├── settings.json         # Theme, typography, hotkey & optional BYOK AI config
│   └── calendar.ics          # Optional imported external calendar overlay
├── days/
│   └── 2026/12/
│       └── 2026-12-17.json   # Daily headline, journal, traces & optional plans
├── reviews/
│   ├── daily-2026-12-17.json
│   ├── weekly-2026-12-14_2026-12-20.json
│   └── monthly-2026-12.json
├── media/                    # Local pasted screenshots & attached hourly photos
└── exports/                  # Generated HTML Monographs, Markdown & CSV files
```

---

## Local MCP Server (`daymark-mcp`)

Let your favorite MCP-compatible AI agent (Antigravity, Claude Desktop, Cursor) read or log directly to your local Daymark timeline with real-time UI live-sync:

```bash
node mcp/daymark-mcp.mjs --vault "C:\Users\<you>\Documents\DaymarkVault"
```

---

## Build from Source

Requires **Node.js 20+** and **npm 10+**.

```bash
git clone https://github.com/DannyWANGD/daymark.git
cd daymark
npm install

npm run dev           # Launch Daymark in Electron dev mode
npm run typecheck     # Strict TypeScript check
npm test              # Run Vitest suite (22 tests)
npm run build         # Production build (main / preload / renderer)
npm run package:win   # Build standalone Windows portable executable
```

---

## Roadmap, Changelog & License

- 📋 Living phased checklist: [ROADMAP.md](./ROADMAP.md)
- 📝 Version history: [CHANGELOG.md](./CHANGELOG.md)
- 🤝 Contributing & beta feedback: [CONTRIBUTING.md](./CONTRIBUTING.md)
- ⚖️ Licensed under the [MIT License](./LICENSE)
