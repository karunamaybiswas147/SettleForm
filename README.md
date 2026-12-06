# Settleform — Merchant Payout Reconciler

A local-first merchant payout reconciliation workspace paired with a scroll-choreographed Three.js 3D hardware stage (`SF-01` Ledger Core).

---

## Website Preview (Playwright Screenshots)

Captured in headless Chromium with WebGL2 enabled (`--enable-unsafe-swiftshader`) via Playwright:

| 3D Ledger Core Stage | Reconciliation Workspace (`STL-1042`) |
| :---: | :---: |
| ![3D Ledger Core Stage](docs/screenshots/hero_3d_stage.png) | ![Reconciliation Workspace](docs/screenshots/workspace_terminal.png) |

<details>
<summary>View Full-Page Website Screenshot</summary>

![Settleform Full Page](docs/screenshots/full_page.png)

</details>

---

## Why This Project Exists

Payment gateway settlement reports often don't line up 1-to-1 with a merchant's internal sales ledger due to gateway fees, partial refunds, missing references, or identical-amount transactions. Floating-point math (`0.1 + 0.2`) introduces rounding drift, and naive auto-matching can silently link the wrong transaction.

**Settleform** solves this entirely in the browser with:
- **Exact Integer-Paise Arithmetic**: All INR amounts are parsed to integer paise (`parseAmount`) so `expected - reported` never suffers from IEEE-754 floating-point drift.
- **Ambiguity Protection**: Transactions with missing or duplicate references and identical amounts are never guessed—they are queued for human review with written evidence.
- **Idempotent Re-Imports & Audit Trail**: Re-importing identical CSVs preserves prior human reviews and adjustments; CSV exports sanitize cells against spreadsheet formula injection.

---

## System Architecture

```mermaid
flowchart LR
    UI["index.html + site.css / terminal.css"] --> MAIN["src/main.js<br/>App Bootstrap & Modal Video Player"]
    MAIN --> SCENE["src/scene.js<br/>Scroll-Driven Three.js WebGL2 Stage<br/>(Canvas2D Fallback)"]
    MAIN --> TERM["src/terminal.js<br/>Reconciliation Workspace UI<br/>(Batch Switcher, Review Queue, CSV Export)"]
    TERM --> LEDGER["src/ledger.js<br/>Integer-Paise Reconciliation Engine<br/>(importPair, reconcile, asCSV)"]
    TERM --> STORE["Browser localStorage<br/>Persisted Reviews & Adjustments"]
```

---

## Reconciliation Engine Flowchart

```mermaid
flowchart TD
    START["Load Workspace - Demo STL-1042, STL-1048 Pair, or Upload CSVs <= 1.5 MB"] --> PARSE["importPair() - Validate headers, unique IDs, YYYY-MM-DD dates & positive INR amounts"]
    PARSE -->|"Parse to integer paise (parseAmount)"| PAYOUTCHECK{"Exactly 1 payout row per batch_id?"}
    PAYOUTCHECK -->|"No"| ERR["Reject import & keep existing workspace intact"]
    PAYOUTCHECK -->|"Yes"| DEDUP{"Identical to already imported CSV data?"}
    DEDUP -->|"Yes"| KEEP["Preserve existing human reviews & adjustments"]
    DEDUP -->|"No"| INDEX["reconcile() - Index sales by typed reference & by type/amount"]

    KEEP --> INDEX
    INDEX --> LINE["Inspect next provider statement line"]
    LINE --> TYPE{"Line type?"}
    TYPE -->|"fee"| FEE["Add to batch fees - Status: Fee"]
    TYPE -->|"payout"| REP["Set batch reported total - Status: Reported"]
    TYPE -->|"sale or refund"| AUTO{"Unique non-empty reference, 1 sales match & exact amount?"}

    AUTO -->|"Yes"| MATCH["Link automatically - Status: Matched"]
    AUTO -->|"No"| PRIOR{"Prior human review recorded for line?"}
    PRIOR -->|"Yes"| REVIEWED["Restore confirmed match - Status: Reviewed"]
    PRIOR -->|"No"| QUEUE["Queue in pending Review list with compatible candidates"]

    QUEUE --> HUMAN["Merchant selects candidate & submits written evidence"]
    HUMAN --> REVIEWED

    FEE --> CALC
    REP --> CALC
    MATCH --> CALC
    REVIEWED --> CALC

    CALC["Compute: expected = sales - refunds - fees + adjustment"] --> DIFF{"difference = expected - reported == 0?"}
    DIFF -->|"Yes"| BAL["Batch Status: Balanced"]
    DIFF -->|"No"| ADJ["Optional: Record Deduction or Credit adjustment with evidence"]
    ADJ --> CALC
    BAL --> EXP["Export audited CSV via asCSV()"]
```

---

## Key Features

- **Scroll-Driven Three.js 3D Stage (`src/scene.js`)**: Persistent WebGL2 scene (with automatic Canvas2D fallback) featuring the 5-layer machined `SF-01` Ledger Core, deep Z-space parallax shards, 3D orbital telemetry conduits with instanced packet streams, dynamic environment lighting transitions, and a 3D Settlement Waterfall Bridge.
- **Exact Integer-Paise Reconciliation (`src/ledger.js`)**: Parses merchant sales ledgers and provider payout reports locally in the browser with strict schema, date, and amount validation, deterministic 1-to-1 reference matching, ambiguity protection, idempotent re-imports, and formula-injection-safe CSV export.
- **Reconciliation Workspace (`src/terminal.js`)**: Built-in sample batch (`STL-1042` with an open ₹30 shortfall), one-click ambiguous ₹150 pair demo (`STL-1048`), custom CSV imports, documented deductions/credits, and persisted review history.
- **Walkthrough Video (`public/walkthrough.webm`)**: Local 1280×720 animated reconciliation walkthrough playable inside the modal viewer.

---

## Project Structure

```text
SettleForm/
├── index.html                        # Entry HTML document
├── public/
│   └── walkthrough.webm              # 1280x720 reconciliation walkthrough video
├── src/
│   ├── main.js                       # App initialization, scroll choreography, video modal
│   ├── scene.js                      # Three.js WebGL2 3D hardware stage + Canvas2D fallback
│   ├── ledger.js                     # Integer-paise parser, matcher, and CSV exporter
│   ├── terminal.js                   # Reconciliation workspace UI & localStorage state
│   ├── site.css                      # Page & 3D stage layout styling
│   └── terminal.css                  # Workspace table, review queue, and badge styling
├── tests/browser/
│   ├── playwright.config.js          # Playwright configuration (1440x900, Vite dev server)
│   ├── experience.spec.js            # WebGL2, Canvas2D fallback, video, and mobile tests
│   ├── reconciliation.spec.js        # End-to-end CSV import, review, and export tests
│   └── fixtures.js                   # Test CSV fixtures
├── docs/screenshots/                 # Playwright-captured website screenshots
└── package.json
```

---

## Local Setup & Commands

```bash
npm install
npm run dev           # Starts Vite dev server at http://localhost:5187
npm run build         # Builds production bundle into dist/
npm run test:browser  # Runs Playwright E2E, WebGL, fallback, video, and mobile tests
```
