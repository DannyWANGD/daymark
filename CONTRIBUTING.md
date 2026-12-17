# Contributing to Daymark

Thank you for your interest in **Daymark** (*Quiet markers of a life in motion*). Whether you are testing a beta release, reporting a visual polish issue, or submitting a pull request, your care is warmly appreciated.

## Design Principles

Before proposing a feature or UI change, please keep Daymark's core ethos in mind:

1. **100% Local-First & Private** — User records belong strictly to plain local JSON files inside the user's chosen Vault directory. Never add telemetry, mandatory accounts, or background network calls.
2. **Dignity over Guilt** — Avoid aggressive productivity scores, red streak warnings, or cluttered dashboards. Prefer calm typography, restraint, and breathing room.
3. **Pure-English UI, Bilingual-Friendly Content** — Keep all interface chrome in crisp English while ensuring CJK text input and rendering stay clean and legible.
4. **Offline-First Craft** — All fonts, icons, and core workflows must work seamlessly without an internet connection.

## Local Development Setup

Requires **Node.js 20+** and **npm 10+**.

```bash
git clone https://github.com/DannyWANGD/daymark.git
cd daymark
npm install

# Run in Electron development mode with hot reload
npm run dev
```

## Verification Before Opening a PR

Please ensure all checks pass locally:

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Vitest unit & integration suite
npm run build       # Production main / preload / renderer build
```

## Reporting Bugs & Beta Feedback

- Open a [Bug Report](https://github.com/DannyWANGD/daymark/issues/new?template=bug_report.md) with your Daymark version (found in **Settings** or by pressing `?`), OS & display scaling (e.g., Windows 11, 150%), steps to reproduce, and screenshots if visual.
- Please never upload personal `DaymarkVault` files or API keys in public issues.
