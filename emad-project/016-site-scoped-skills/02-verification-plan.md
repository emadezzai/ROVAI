# 016 site-scoped-skills — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest; Playwright `dist/` with fixture page served from a local http server at a matching host (`tests/fixtures/pages/basic.html`); live dev app
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | e2e: skill with pattern for fixture origin → new chat shows suggestion + slash "This site" first; screenshot | playwright + emad-live-testing | verification/01-ac01-suggest/run.log; verification/01-ac01-suggest/screenshot.png; verification/01-ac01-suggest/playwright-report.json |
| AC-02 | R1 | V2 | Unit: include+exclude both match → excluded, reason returned | vitest | verification/02-ac02-exclude/run.log |
| AC-03 | R2 | V3 | Unit `siteSkills` + e2e on other origin: siteOnly skill absent from slash; catalog (014) unit asserts absence | vitest + playwright | verification/03-ac03-site-only/run.log |
| AC-04 | R2 | V3 | e2e: click "Don't suggest" → storage snapshot before/after shows origin added; reopen panel → no suggestions, slash order same | playwright + evidence.py snapshot | verification/04-ac04-mute/run.log; verification/04-ac04-mute/db-proof.json; verification/04-ac04-mute/screenshot.png |
| AC-05 | R2 | V3 | Unit `compilePattern` spec table (valid/invalid); component test: invalid pattern blocks save, IDB unchanged | vitest + evidence.py snapshot --expect unchanged | verification/05-ac05-pattern/run.log; verification/05-ac05-pattern/db-proof.json |
| AC-06 | R1 | V2 | Component test: typing hides suggestions | vitest | verification/06-ac06-hide-on-type/run.log |

## Side gates
- Regression: full gate; `tests/unit/skills.test.ts` green.

## Verification Infrastructure Lifecycle
- No change (014 added skills globs).

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
