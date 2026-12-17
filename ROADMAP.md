# Daymark — Specification & Implementation Roadmap

> **Project:** Daymark (*Quiet markers of a life in motion.*)  
> **Platform:** Native Windows Desktop (Electron + React + TypeScript + Tailwind CSS)  
> **Interface:** 100% Pure English · Alabaster (Light) & Obsidian (Dark) Editorial Themes  
> **Storage:** 100% Local-First Daily JSON (`YYYY-MM-DD.json`) + Local Media + Markdown/CSV Export  
> **Purpose:** Record the trace of every day and every hour with elevated aesthetic calm—supporting clarity, rhythm, and gentle personal growth.

---

## Product Architecture Summary

- **Vault Layout** (user-selected local directory, default `Documents\DaymarkVault`):
  - `config/categories.json` — 2-level life taxonomy, curated mineral pigments, Lucide icons, default energy profile (`high | neutral | low | restorative`)
  - `config/settings.json` — theme (`alabaster | obsidian`), global hotkey (`Alt+Shift+Space`), snap precision (`15` min), close-to-tray behavior, opt-in AI provider config
  - `days/YYYY/MM/YYYY-MM-DD.json` — strict atomic daily records (headline, reflection, ordered traces in integer minutes `0..1440`, notes, local attachment references)
  - `media/YYYY/MM/` — local photos & pasted screenshots attached to hourly traces
  - `exports/` — generated Markdown (`.md`) and CSV (`.csv`) archives
- **Design Language ("Alabaster & Obsidian")**:
  - Offline bundled fonts: **Instrument Serif** (dates & headlines), **Inter** (UI & notes), **JetBrains Mono** (tabular timestamps & telemetry)
  - Warm Alabaster Paper (`#F7F5F0`) / Matte Obsidian (`#0E0F11`), crisp 1px hairlines, Burnt Terracotta (`#B85D3B` / `#D97C54`) living meridian indicator, desaturated mineral category pigments

---

## Phased Delivery Checklist

### Phase 0 — Repository, Identity & Specification
- [x] Research FluxTime 3.0 workflow (interstitial journaling, 24h timeline, zero-friction energy curve)
- [x] Finalize product requirements, aesthetic system, and local JSON schema
- [x] Select project identity (**Daymark**) and create public GitHub repository (`DannyWANGD/daymark`)
- [x] Write `README.md`, `.gitignore`, and this living `ROADMAP.md` checklist and push initial commit

### Phase 1 — Electron + Vite Scaffold & Editorial Design Tokens
- [x] Initialize Electron + `electron-vite` + React 19 + TypeScript + Tailwind CSS v4 project
- [x] Bundle offline fonts (`@fontsource/instrument-serif`, `@fontsource/inter`, `@fontsource/jetbrains-mono`)
- [x] Define **Alabaster (Light)** and **Obsidian (Dark)** CSS design tokens and mineral category palette
- [x] Generate crisp vector & raster Daymark app/tray icons for Windows
- [x] Commit & push Phase 1 milestone to GitHub

### Phase 2 — Local Vault Engine & Native Windows Services
- [x] Define strict TypeScript domain types (`DayRecord`, `TraceEntry`, `Category`, `AppSettings`, `AIReviewConfig`)
- [x] Implement crash-safe atomic JSON Vault service (`write .tmp -> rename`) with directory scanning
- [x] Implement local media attachment service (file import, clipboard PNG/JPEG paste, secure `daymark-media://` protocol)
- [x] Implement one-click **Markdown (`.md`)** and **CSV (`.csv`)** exporter (day / month / year / full vault)
- [x] Implement interstitial **Stream** parser (`#category` tagging, `@HH:MM` backdating, auto-close previous ongoing trace)
- [x] Implement Windows **System Tray**, close-to-tray behavior, **Global Hotkey (`Alt+Shift+Space`)**, and floating **Quick Trace** window
- [x] Implement 100% opt-in local/BYOK AI client (Ollama / OpenAI-compatible / Gemini — dormant by default)
- [x] Commit & push Phase 2 milestone to GitHub

### Phase 3 — Core `Today` Workspace & Floating `Quick Trace`
- [x] Build custom frameless Windows editorial titlebar with live ongoing status indicator and window controls
- [x] Build collapsible left navigation rail (`Today`, `Chronicle`, `Review`, `Pillars`, theme toggle, Vault indicator)
- [x] Build interactive **24-Hour Timeline (`00:00–24:00`)** with drag-to-create, resize, move, `Alt+Drag` duplicate, 15m/5m snap, living current-time meridian hairline, and `Ctrl+Z / Ctrl+Y` undo/redo
- [x] Build **Interstitial `Stream`** right pane with 1-line capture, quick category chips, and active trace controls
- [x] Build **Trace `Inspector`** with Markdown notes, energy override, and `Ctrl+V` / drag-drop local photo attachment gallery & lightbox
- [x] Build editable serif **Daily Headline** and gentle momentum coverage readout
- [x] Build borderless floating **Quick Trace Spotlight** UI synced in real time with the main window
- [x] Commit & push Phase 3 milestone to GitHub

### Phase 4 — `Chronicle`, `Review`, `Pillars` & First-Run Onboarding
- [x] Build **365×24h Annual Life Mosaic** on High-DPI Canvas with month dividers, interactive crosshair preview, click-to-jump, and Category Spotlight filter
- [x] Build **7-Day Week Tapestry** with daily headlines and click-to-edit navigation
- [x] Build **Archive Full-Text Search** and *On This Day* memory lookup across all local JSON files
- [x] Build **Review Telemetry**: time allocation bars, stacked daily rhythm SVG chart, and automatic **Circadian Energy Curve**
- [x] Build **Daily Reflection** editor + opt-in **AI Reflection Synthesis** drawer (Ollama / OpenAI / Gemini)
- [x] Build **Pillars** 2-level category & mineral pigment editor + **Export Center** (Markdown & CSV)
- [x] Build **Settings** panel (Vault folder picker, theme, hotkey, snap interval, AI config) & graceful **First-Run Onboarding** (Start Blank or Seed 14-Day Sample Archive)
- [x] Commit & push Phase 4 milestone to GitHub

### Phase 5 — Verification, Tests & Production Build
- [x] Write Vitest automated test suite (atomic vault persistence, stream parser, timeline math, circadian energy curve, MD/CSV export)
- [x] Pass `npm run typecheck`, `npm test`, and `npm run build` with zero errors
- [x] Perform live Windows Electron launch & interactive smoke test (Vault init, logging, mosaic, theme switch, tray)
- [x] Verify Windows portable packaging readiness (`electron-builder`)
- [x] Check off all completed items in `ROADMAP.md` and push final v1.0 release commit to GitHub

### Phase 6 — v1.0.1 Polish (Typography, Warm Dusk & DeepSeek)
- [x] Replace typography with refined minimalist offline pairings (**Swiss Minimal**: Geist + IBM Plex Mono default, plus **Atelier Soft** & **Gallery Serif** presets in Settings)
- [x] Redesign Dark Mode into **Warm Dusk** (`#1D1C1A` lifted warm charcoal + `#E8E4DB` parchment ink) to eliminate eye halation and cold gloom
- [x] Add dedicated **DeepSeek API** provider (`deepseek-chat` V3 & `deepseek-reasoner` R1) with live **Test Connection**
- [x] Unlock **Ask Archive** Q&A inside `Review` and **AI Backfill** natural-language timeline parsing inside `Today → Stream`
- [x] Clarify `Pillars` as `Categories & Export` with clearer workflow guidance
- [x] Upgrade typography with **Newsreader** (true italic, zero faux-oblique), **Manrope**, **Plus Jakarta Sans**, **Geist / Geist Mono**, crisp CJK fallback (`PingFang SC / Microsoft YaHei UI`), sculptural split Date Header, and 1-click titlebar font switcher
- [x] Switch AI networking to Electron `net.fetch` (respects Windows system proxy/VPN) with smart endpoint normalization & clear network diagnostics
- [x] Add real-time `fs.watch` listener on `days/` and `config/` so external AI agents (e.g., Antigravity) editing local JSON files live-sync into the open Daymark window
- [x] Elevate AI & Daily Reflection into a flagship full-width **Reflection Studio** at top of `Review` with custom **EditorialMarkdown** rendering, numbered pattern cards, Read/Edit Daily Journal toggle, prominent `Today` `AI Reflect` / `AI Title` / `AI Backfill` actions

---

## v1.1 — Living Rhythm, Horizons & Open Local Ecosystem

### Phase 7 — Two-Day Canvas, Optional Plan Track & Effortless Ergonomics
- [x] Upgrade `Today` to a **2-Day Side-by-Side 24-Hour Canvas** (default `Yesterday | Today`, toggleable `1d / 2d`, step smoothly to `Today | Tomorrow`)
- [x] Add optional **`Plan vs. Actual` Split Track (`S`)** with ghost planned blocks and 1-click promote-to-actual
- [x] Add **Hover Gap Quick-Fill** (`+ Mark gap`), **Magnetic Edge Snapping**, **Inline Double-Click Title Edit**, and **Block Right-Click Context Menu**
- [x] Add **Daily Anchors** (`config/anchors.json`) with 1-click stamp popover in `Today`
- [x] Add optional **Gentle Hourly Nudge** Windows notifications, **Launch silently at login**, and in-app **`Ctrl+P` Command Palette**
- [x] Commit & push Phase 7 milestone to GitHub

### Phase 8 — Horizons Goals, Gentle AI Scheduling, 30-Day Trendline & `.ics` Overlay
- [x] Build **`Horizons`** view (`config/goals.json`): weekly/monthly/annual hour targets linked to categories with calm progress bars & sparklines
- [x] Add **DeepSeek `Plan My Day`** gentle energy-aware scheduler placing blocks into real circadian peak windows
- [x] Add **30-Day Momentum & 7-Day Moving Average Trendline** inside `Review`
- [x] Add local **`.ics` Calendar Overlay** (`config/calendar.ics`) rendering subtle reference events on the 24h rail
- [x] Commit & push Phase 8 milestone to GitHub

### Phase 9 — Memory Gallery, Monthly Letter, Printable Monograph & Local MCP Server
- [x] Build **`Chronicle` Memory Gallery** (visual filmstrip of local attached hourly photos) and real **On This Day / Echoes** retrospective
- [x] Add **Monthly AI Growth Letter** inside `Review → Reflection Studio`
- [x] Add **Printable Annual Monograph Export** (self-contained editorial HTML ready for `Print → Save as PDF`)
- [x] Build local stdio **`daymark-mcp`** server (`mcp/daymark-mcp.mjs`) exposing structured calendar/review tools with live UI sync
- [x] Write Vitest coverage for all v1.1 features, verify live smoke test, package **Daymark v1.1.0**, check off `ROADMAP.md`, and push to GitHub

---

## v1.2 — Precision Proportions, Granular Horizons & Literary Reflection Studio

### Phase 10 — Resizable 4:6 Layout, Sub-Category Horizons & Editorial Reviews
- [x] Make `Today` columns manually resizable via smooth vertical drag splitters (both Yesterday/Today split and Timeline/Stream split, persisted locally, double-click to reset)
- [x] Set default 2-Day width ratio to **`4:6`** (`Yesterday 40% | Today 60%`) with pixel-aligned column headers
- [x] Upgrade `Horizons` to bind directly to specific **Sub-Categories** (with inline `+ New sub` creation) + optional **Keyword Filter** (e.g. `ROS2`)
- [x] Separate **Weekly Review** (Stoic Energy Audit + 15-min experiment) and **Monthly Review** (YearCompass High/Low Contrast + Keeps/Goodbyes + Editorial Letter) with independent period steppers & persistent local `reviews/` JSON archive
- [x] Enrich AI reflection prompts to avoid dry timesheet recaps and include **Curated Sparks** (true stories, essays, books, passages, and verified clickable links)
- [x] Redesign **Journal Archive** into a two-pane book-page browser with chronological volume index, miniature 24-hour day color ribbon, guided reflection templates, and clickable Markdown links
- [x] Pass full test suite, live smoke test, package **Daymark v1.2.0**, and push to GitHub

---

## v1.3 — 3-Tier Chronicle, Work-Alongside Capture & Separated Reflection Archives

### Phase 11 — Month 30×24 Matrix, Year Atlas, Daytime Flow & Review Separation
- [x] Redesign `Chronicle` into 3 clear time-scale visualizations: **Week (`7×24h`)**, **Month (`30×24h` wide readable daily ribbons — new default)**, and **Year Atlas (12 monthly mini-calendar heatmaps + click month to drill into `30×24h` + 12-month stacked comparison)**
- [x] Optimize daytime **"start working → log right away"** flow: 1-click **Begin Working** Horizon launchers in `Stream` & `Quick Trace` (auto-tagging exact Category + Sub-Category), inline mid-work **Quick Note** append, **`-15m` forgot-to-stop recovery**, inline sub-category pills, and live active task status + 1-click Finish in Windows System Tray
- [x] Cleanly separate **Daily Review** (Personal Daily Journal + dedicated Evening AI Daily Review stored in `reviews/daily-YYYY-MM-DD.json`), **Weekly Review** (with own Saved Weeks archive shelf in `reviews/weekly-*.json`), and **Monthly Review** (with own Saved Chapters archive shelf in `reviews/monthly-*.json`) — never dumping weekly/monthly recaps into Daily Journal
- [x] Fix `+ Prompt Template` click bug caused by premature `revision` reload race overwriting the journal draft & bouncing out of Edit mode; add outside-click close, auto-focus, and live `Saved` indicator
- [x] Pass full Vitest suite (7 files / 20 tests), live Electron smoke test, package **Daymark v1.3.0**, and push to GitHub

---

## v1.4 — Adaptive Multi-Line Notes, Curated Research & Life Taxonomy & Architectural Polish

### Phase 12 — Multi-Line Timeline Notes, Divergent Editorial Libraries & Ergonomic Refinement
- [x] Render bottom-anchored, dynamically height-aware multi-line **Field Notes** inside timeline blocks (preserving line breaks & adjusting visible lines smoothly as block duration/density changes), plus 380ms live debounced auto-save in `TraceInspector`
- [x] Upgrade Daily, Weekly & Monthly AI Review prompts for **divergent curiosity & wide-ranging knowledge** (`CURIOSITY · RABBIT HOLE`, true stories, essays, books) and upgrade Weekly & Monthly Reviews into full **Two-Pane Searchable Editorial Archive Libraries**
- [x] Redesign default categories, daily anchors & Horizons into a balanced **Research & Life Taxonomy** (`Research & Lab`, `Study & Reading`, `Rest & Recharge`, `Experiences & Outings`, `Unwind & Culture`, `Life & Admin`) with 100% ID-compatible 1-click **Curated Preset** loaders
- [x] De-clutter `Today` header into a calm 3-action bar (`Anchors` · `Plan My Day` · unified `View` popover) and add a **Collapsible Sidebar Icon Rail (`[`)**
- [x] Add **Sub-Category quick switcher** inside timeline block right-click menu, keyboard **`Delete`/`Backspace`** removal, and actionable **`Undo`** toast
- [x] Add full-lifecycle **Midnight Rollover** (30s check + `powerMonitor` system resume) and **Global Persistent Ongoing Trace** across all dates and views in `Titlebar`
- [x] Add **In-Memory Vault Index Cache** with scoped `day / review / config` invalidation and granular renderer revisions for effortless multi-year scale
- [x] Pass full Vitest suite, live Electron smoke test, package **Daymark v1.4.0**, and push to GitHub

---

## v1.5 — Single-Day `Plan | Actual` Canvas, Right-Hand `AI Plan` Co-Pilot & `▶ Start` Launchers

### Phase 13 — Focused Single-Day Blueprint → Actual Closed Loop
- [x] Simplify `Today` to a focused **Single-Day 24-Hour Canvas** with **`Plan Blueprint | Actual Trace`** visible by default (`38:62` resizable split, double-click to reset)
- [x] Upgrade right pane into **3 clean tabs (`Stream | AI Plan | Inspector`)** — replacing the isolated `Plan My Day` modal and redundant `AI Backfill` drawer with a unified multi-turn **`AI Plan`** co-pilot (with high-precision circadian, sub-category, clock-aware, non-overlapping prompts + optional `Backfill Past` toggle)
- [x] Apply AI schedules directly into the `Plan` column with instant `Ctrl+Z` / `Undo` support and conversational refinement
- [x] Turn every `Plan` block into a tactile **`▶ Start`** launcher (starts a live ongoing trace in `Actual` from right now inheriting title, category, sub-category & notes), plus draggable/resizable Plan blocks and **`Up Next · From Plan`** quick-start cards in `Stream`
- [x] Pass full Vitest suite, live Electron smoke test, refresh showcase screenshots, package **`Daymark-1.5.0-portable.exe`**, push to GitHub, and publish Release
