# Daymark

> *Quiet markers of a life in motion.*

**Daymark** is a local-first, English-language hourly life archive for Windows. Inspired by FluxTime 3.0's effortless interstitial logging and Alexander Lyubishchev's time accounting, Daymark pairs calm Swiss-editorial aesthetics with 100% local ownership—designed to help you witness every hour of your days, notice quiet growth, and rebuild steadiness without pressure or guilt.

## Philosophy

- **Dignity over guilt** — No shrill alarms, red productivity warnings, or corporate timesheets. Every logged hour is simply a calm mark on the tapestry of your life.
- **100% Local-First** — Every day is stored as a clean, inspectable JSON file (`days/YYYY/MM/YYYY-MM-DD.json`) inside a folder you own. Zero cloud, zero accounts, zero telemetry.
- **Effortless Dual-Mode Capture** — Log seamlessly via a 1-line interstitial **Stream** (type what you switched to; duration calculates automatically) or directly paint and resize blocks on a **24-Hour Timeline**.
- **Built to Endure** — Offline bundled typography (*Instrument Serif*, *Inter*, *JetBrains Mono*), atomic crash-safe writes, local photo attachments, and one-click **Markdown** and **CSV** export.

## Core Views (v1.1)

1. **Today** — Default **2-Day Side-by-Side 24-Hour Canvas** (`Yesterday | Today` or `Today | Tomorrow`, toggleable `1-Day / 2-Day`), optional **`Plan vs. Actual` Split Track (`S`)**, hover **Gap Quick-Fill**, magnetic edge snapping, inline double-click rename, right-click menu, **Daily Anchors**, AI **Plan My Day**, interstitial `Stream` + `AI Backfill`, photo attachments (`Ctrl+V`), and **`Ctrl+P` Command Palette**.
2. **Quick Trace** — System-wide floating spotlight (`Alt+Shift+Space`) + optional gentle hourly Windows check-in nudges & silent launch at login.
3. **Chronicle** — High-DPI **365×24h Annual Life Mosaic** with category spotlighting, 7-day **Week Tapestry**, **Visual Memory Gallery**, full-text search, and real **On This Day / Echoes**.
4. **Review & Reflection Studio** — Magazine-grade full-width **Editorial Reflection Studio** (`AI Reflection`, `Ask Archive`, `Monthly Growth Letter`, and `Read/Edit Daily Journal` with Markdown typography), automatic **Circadian Energy Curve**, and **30-Day Moving Average Momentum Trendline**.
5. **Horizons** — Calm weekly/monthly/annual hour goals connected to your categories with 14-day rhythm sparklines.
6. **Categories, Anchors & Export** — Custom 2-level taxonomy, recurring Daily Anchors editor, `.ics` calendar overlay, and one-click **Printable Keepsake Monograph (HTML → PDF)**, **Markdown**, and **CSV** export.

## Local MCP Server (`daymark-mcp`)

Connect any MCP-compatible AI assistant (Antigravity, Claude Desktop, Cursor) directly to your local vault with real-time UI sync:

```bash
node mcp/daymark-mcp.mjs --vault "C:\Users\<you>\Documents\DaymarkVault"
```

## Development

```bash
npm install
npm run dev       # Run Daymark in Electron development mode
npm test          # Run Vitest unit suite
npm run typecheck # TypeScript strict check
npm run build     # Build Electron main, preload, and renderer
npm run package:win # Build standalone portable Windows executable
```

See [ROADMAP.md](./ROADMAP.md) for the live phased specification and implementation checklist.
