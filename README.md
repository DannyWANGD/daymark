# Daymark

> *Quiet markers of a life in motion.*

**Daymark** is a local-first, English-language hourly life archive for Windows. Inspired by FluxTime 3.0's effortless interstitial logging and Alexander Lyubishchev's time accounting, Daymark pairs calm Swiss-editorial aesthetics with 100% local ownership—designed to help you witness every hour of your days, notice quiet growth, and rebuild steadiness without pressure or guilt.

## Philosophy

- **Dignity over guilt** — No shrill alarms, red productivity warnings, or corporate timesheets. Every logged hour is simply a calm mark on the tapestry of your life.
- **100% Local-First** — Every day is stored as a clean, inspectable JSON file (`days/YYYY/MM/YYYY-MM-DD.json`) inside a folder you own. Zero cloud, zero accounts, zero telemetry.
- **Effortless Dual-Mode Capture** — Log seamlessly via a 1-line interstitial **Stream** (type what you switched to; duration calculates automatically) or directly paint and resize blocks on a **24-Hour Timeline**.
- **Built to Endure** — Offline bundled typography (*Instrument Serif*, *Inter*, *JetBrains Mono*), atomic crash-safe writes, local photo attachments, and one-click **Markdown** and **CSV** export.

## Core Views

1. **Today** — 24-hour interactive timeline (`00:00–24:00`) with magnetic snapping, living meridian current-time hairline, interstitial `Stream` shorthand (`#category`, `@HH:MM`), block `Inspector` with clipboard photo paste (`Ctrl+V`), and an editable Daily Headline.
2. **Quick Trace** — System-wide floating spotlight (`Alt+Shift+Space`) accessible even when Daymark rests quietly in the Windows System Tray.
3. **Chronicle** — High-DPI **365×24h Annual Life Mosaic** with category spotlight filtering, 7-day **Week Tapestry**, full-text **Archive Search**, and *On This Day* memories.
4. **Review** — Time distribution, automatic **Circadian Energy Curve** (computed passively from category energy profiles), manual daily reflection, and optional **100% opt-in AI Reflection** (local Ollama or BYOK OpenAI/Gemini).
5. **Pillars & Settings** — Custom 2-level life taxonomy, museum-grade mineral pigments, Vault switcher, and Markdown/CSV Exporter.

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
