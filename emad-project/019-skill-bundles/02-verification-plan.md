# 019 skill-bundles — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest with `fake-indexeddb` (already used by IDB tests; confirm via `tools/test_map.py`); Playwright `dist/` + fake LLM; live dev app
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | e2e: fake LLM `use_skill` → `read_skill_file{path}` → text; activity row shows path; screenshot | playwright + emad-live-testing | verification/01-ac01-read-file/run.log; verification/01-ac01-read-file/screenshot.png; verification/01-ac01-read-file/playwright-report.json |
| AC-02 | R3 | V4 | Unit: tool absent from step tools when no active skill; e2e fake LLM calls it without skill → unknown-tool error; interrogate: cross-skill file access | vitest + playwright + emad-interrogate | verification/02-ac02-tool-scope/run.log; verification/02-ac02-tool-scope/interrogate.md |
| AC-03 | R3 | V4 | Unit: allowlist/size/count; component: mixed upload → 2 rejected 2 added; IDB snapshot before/after shows only 2 new files; interrogate upload brief | vitest + evidence.py snapshot + emad-interrogate | verification/03-ac03-upload/run.log; verification/03-ac03-upload/db-proof.json; verification/03-ac03-upload/interrogate.md |
| AC-04 | R2 | V3 | Unit `brokenRefs`; live: save with missing ref → banner, record saved (snapshot) | vitest + emad-live-testing + evidence.py snapshot | verification/04-ac04-broken-ref/run.log; verification/04-ac04-broken-ref/screenshot.png; verification/04-ac04-broken-ref/db-proof.json |
| AC-05 | R3 | V4 | Unit: `..`, absolute, encoded traversal rejected; interrogate | vitest + emad-interrogate | verification/05-ac05-traversal/run.log; verification/05-ac05-traversal/interrogate.md |
| AC-06 | R2 | V3 | Unit (mock FileSystemDirectoryHandle, existing folder sync test style): bundle written as `skills/brand-copy-review/SKILL.md` + files; round trip import; legacy JSON still imports; dir listing snapshot | vitest + evidence.py snapshot | verification/06-ac06-sync/run.log; verification/06-ac06-sync/db-proof.json |

## Side gates
- Regression: IDB upgrade test 3→4 keeps existing stores' data (`tests/unit/skills-files.test.ts`); full gate.

## Verification Infrastructure Lifecycle
- No change.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
