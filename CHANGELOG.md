# Changelog

All notable changes to **Daymark** are documented here.

---

## [1.5.0] — 2026-12-17

### Changed & Added
- **Focused Single-Day `Plan Blueprint | Actual Trace` Canvas**: Removed the 2-day dual-column view on `Today` in favor of a calm, spacious single-day canvas with the **`Plan` column shown by default** (resizable `38:62` divider, double-click to reset; switch days cleanly via `← / →` or header buttons).
- **Unified Right-Hand `AI Plan` Co-Pilot (`Stream | AI Plan | Inspector`)**: Replaced the isolated `Plan My Day` popup modal and the old `AI Backfill` strip in `Stream` with a dedicated conversational **`AI Plan`** tab right beside the timeline—applying structured schedules straight into `Plan` with exact Category + Sub-Category bindings, circadian peak placement, zero overlaps, current-time awareness, multi-turn refinement, instant `Ctrl+Z` Undo, and a `Backfill Past` mode toggle.
- **`Plan` Blocks as Live `▶ Start` Launchers**: Click **`▶ Start`** on any Plan block (or from `Up Next · From Plan` at the top of `Stream`) to begin recording a real live trace in `Actual` from right now; Plan blocks can also be dragged, resized, renamed inline, or logged at their planned interval (`✓`).

---

## [1.4.0] — 2026-12-17

### Added
- **Adaptive Multi-Line Field Notes on Timeline Blocks**: Notes now anchor cleanly toward the lower portion of each timeline block and automatically scale their visible line count to match block height and vertical density, preserving manual line breaks.
- **380ms Live Auto-Save in Trace Inspector**: Field notes save smoothly as you type (and flush on unmount), rendering live inside timeline blocks without ever losing unsaved text.
- **Curated Research & Life Taxonomy & Horizons Preset**: Refined 6-pillar taxonomy (`Research & Lab`, `Study & Reading`, `Rest & Recharge`, `Experiences & Outings`, `Unwind & Culture`, `Life & Admin`) with 100% backwards-compatible parent IDs, 5 sub-category-bound Horizons, and 1-click preset loaders.
- **Two-Pane Weekly & Monthly Archival Libraries**: Full-text searchable left-hand shelves for browsing archived Weekly Reviews and Monthly Monographs alongside the reading spread.
- **Divergent Curiosity AI Prompts**: Upgraded Daily, Weekly, and Monthly review prompts to go far beyond schedule recaps—introducing `CURIOSITY · RABBIT HOLE` cards, historical anecdotes, essays, books, and cross-disciplinary lenses.
- **Collapsible Sidebar Icon Rail (`[`)** and **De-Cluttered `Today` Header**: Unified `View` popover (`1d/2d`, `Plan`, `Compact/Balanced/Expanded`) plus +148px horizontal breathing room when collapsed.
- **Right-Click Sub-Category Switcher, `Delete` Key & Actionable `Undo` Toast**: Instant sub-category tagging from the timeline context menu and 1-click undo after removing a block.
- **Midnight Rollover & Persistent Global Active Trace**: Automatically steps into the new day after overnight tray sleep (`powerMonitor` wake + 30s check) and keeps your active timer visible in the Titlebar across every date and view.
- **In-Memory Vault Index Cache & Scoped Change Events**: Instant multi-year reads with granular `day / review / config` invalidation.
- **In-App Quick Guide (`?`)**, updated shortcuts sheet, and version display.

---

## [1.3.0] — 2026-12-16

### Added
- **3-Tier Chronicle Visualizations**: `Week (7×24h)`, **`Month (30×24h)`** (new wide-column default), and **`Year Atlas`** (12 monthly calendar heatmaps + 12-month stacked comparison).
- **Daytime Work-Alongside Flow**: 1-click Horizon quick-start chips in `Stream` & `Quick Trace`, inline mid-work Quick Note append, `-15m` forgot-to-stop recovery, inline sub-category pills, and live active task status + 1-click Finish in the Windows System Tray.
- **Strict Separation of Daily, Weekly & Monthly Reviews**: Dedicated Daily Review (Personal Journal + Evening AI Daily Review), Weekly Review, and Monthly Review archives stored independently in `reviews/`.

### Fixed
- Resolved a race condition where clicking `+ Prompt Template` in Daily Journal could be overwritten by a premature reload before atomic disk write finished.

---

## [1.2.0] — 2026-12-16

### Added
- Manually resizable `Today` splitters (`Yesterday 40% | Today 60%` default `4:6` ratio + resizable Stream/Inspector pane, double-click to reset).
- Granular **Sub-Category** + **Keyword** bindings for `Horizons` goals with inline sub-category creation.
- Editorial **Weekly Review** (Stoic Energy Audit) & **Monthly Review** (YearCompass) with **Curated Sparks** and two-pane Daily Journal archive.

---

## [1.1.0] — 2026-12-16

### Added
- 2-Day side-by-side `Today` canvas, optional `Plan vs. Actual` split track (`S`), hover Gap Quick-Fill, magnetic edge snapping, inline double-click rename, and right-click context menu.
- **Daily Anchors**, **Horizons**, **AI Plan My Day**, **30-Day 7-Day Moving Average Trendline**, local **`.ics` Calendar Overlay**, **Chronicle Memory Gallery & On This Day Echoes**, **Printable Keepsake Monograph (HTML → PDF)**, **Gentle Hourly Nudge**, **`Ctrl+P` Command Palette**, and standalone local stdio **`daymark-mcp`** server.

---

## [1.0.0 – 1.0.3] — 2026-12-16

### Added
- Initial release of **Daymark**: local-first atomic JSON Vault, 24-hour interactive timeline, interstitial `Stream`, floating `Quick Trace` (`Alt+Shift+Space`), Windows System Tray, offline bundled typography (**Editorial Journal**: `Newsreader` + `Manrope` + `IBM Plex Mono`), **Alabaster** & **Warm Dusk** themes, dedicated **DeepSeek** / Ollama / OpenAI / Gemini BYOK AI over Electron `net.fetch`, live `fs.watch` sync, and Markdown/CSV export.
