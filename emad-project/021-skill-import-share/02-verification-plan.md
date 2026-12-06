# 021 skill-import-share — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest with mocked `fetch` (GitHub API fixtures under `ROVAI/tests/fixtures/skills/`); Playwright `dist/` with a local static server serving a fixture skill folder + zip; live dev app
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Unit fetch-package (tree/raw/zip URLs, commit captured); e2e: import from local URL → review → install; IDB snapshot shows skill + 4 files + source | vitest + playwright + emad-live-testing + evidence.py snapshot | verification/01-ac01-url-import/run.log; verification/01-ac01-url-import/screenshot.png; verification/01-ac01-url-import/playwright-report.json; verification/01-ac01-url-import/db-proof.json |
| AC-02 | R3 | V4 | Unit `capabilities()` table: every declared tool/pattern/MCP requirement appears; interrogate: craft package hiding a capability | vitest + emad-interrogate | verification/02-ac02-capabilities/run.log; verification/02-ac02-capabilities/interrogate.md |
| AC-03 | R3 | V4 | Unit: installed skill excluded from 014 catalog until a `by:'user'` run, then included; storage snapshot shows invocation flip | vitest + evidence.py snapshot + emad-interrogate | verification/03-ac03-trust/run.log; verification/03-ac03-trust/db-proof.json; verification/03-ac03-trust/interrogate.md |
| AC-04 | R3 | V4 | e2e: fixture update adds `requires.mcp` → review dialog shown again; apply saves (snapshot) | playwright + evidence.py snapshot + emad-interrogate | verification/04-ac04-update/run.log; verification/04-ac04-update/db-proof.json; verification/04-ac04-update/interrogate.md |
| AC-05 | R2 | V3 | Component test: clash forces copy/replace choice; copy saved as `-2` (snapshot) | vitest + evidence.py snapshot | verification/05-ac05-clash/run.log; verification/05-ac05-clash/db-proof.json |
| AC-06 | R3 | V4 | Unit (mock dir handles): new remote skill → pendingReview, not in skills store, not in catalog; interrogate | vitest + evidence.py snapshot + emad-interrogate | verification/06-ac06-sync-gate/run.log; verification/06-ac06-sync-gate/db-proof.json; verification/06-ac06-sync-gate/interrogate.md |
| AC-07 | R2 | V3 | Unit with managed storage mock → import locked; IDB unchanged | vitest + evidence.py snapshot --expect unchanged | verification/07-ac07-policy/run.log; verification/07-ac07-policy/db-proof.json |

## Side gates
- Regression: legacy JSON import still works (`skills-package.test.ts`); zip-bomb unit; full gate; `security_gate.py`.

## Verification Infrastructure Lifecycle
- Add fixture skill folder + zip under `ROVAI/tests/fixtures/skills/`.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
