# Settleform — Merchant Payout Reconciler

A local-first merchant payout reconciliation workspace paired with a scroll-choreographed Three.js 3D hardware stage.

## Features

- **Scroll-Driven Three.js 3D Stage (`src/scene.js`)**: Persistent WebGL2 scene (with Canvas2D fallback) featuring the 5-layer machined `SF-01` Ledger Core, deep Z-space parallax shards, 3D orbital telemetry conduits with instanced packet streams, dynamic environment lighting transitions, and a 3D Settlement Waterfall Bridge.
- **Exact Integer-Paise Reconciliation (`src/ledger.js`)**: Parses merchant sales ledgers and provider payout reports locally in the browser with strict schema/date/amount validation, deterministic 1-to-1 reference matching, ambiguity protection for identical unreferenced transactions, idempotent re-imports, and formula-injection-safe CSV export.
- **Reconciliation Workspace (`src/terminal.js`)**: Built-in sample batch (`STL-1042` with an open ₹30 shortfall), one-click ambiguous ₹150 pair demo, custom CSV imports, documented deductions/credits, and persisted review history.
- **Walkthrough Video (`public/walkthrough.webm`)**: Local 1280×720 animated reconciliation walkthrough playable inside the modal viewer.

##Flowchart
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
## Local Setup & Commands

```bash
npm install
npm run dev           # Starts Vite dev server at http://localhost:5187
npm run build         # Builds production bundle into dist/
npm run test:browser  # Runs Playwright E2E, WebGL, fallback, video, and mobile tests
```
