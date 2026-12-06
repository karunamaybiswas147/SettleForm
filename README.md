# Settleform — Merchant Payout Reconciler

A local-first merchant payout reconciliation workspace paired with a scroll-choreographed Three.js 3D hardware stage.

## Features

- **Scroll-Driven Three.js 3D Stage (`src/scene.js`)**: Persistent WebGL2 scene (with Canvas2D fallback) featuring the 5-layer machined `SF-01` Ledger Core, deep Z-space parallax shards, 3D orbital telemetry conduits with instanced packet streams, dynamic environment lighting transitions, and a 3D Settlement Waterfall Bridge.
- **Exact Integer-Paise Reconciliation (`src/ledger.js`)**: Parses merchant sales ledgers and provider payout reports locally in the browser with strict schema/date/amount validation, deterministic 1-to-1 reference matching, ambiguity protection for identical unreferenced transactions, idempotent re-imports, and formula-injection-safe CSV export.
- **Reconciliation Workspace (`src/terminal.js`)**: Built-in sample batch (`STL-1042` with an open ₹30 shortfall), one-click ambiguous ₹150 pair demo, custom CSV imports, documented deductions/credits, and persisted review history.
- **Walkthrough Video (`public/walkthrough.webm`)**: Local 1280×720 animated reconciliation walkthrough playable inside the modal viewer.

## Local Setup & Commands

```bash
npm install
npm run dev           # Starts Vite dev server at http://localhost:5187
npm run build         # Builds production bundle into dist/
npm run test:browser  # Runs Playwright E2E, WebGL, fallback, video, and mobile tests
```
