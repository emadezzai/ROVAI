# 017 skill-launch-surfaces — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest with chrome API mocks (existing `tests/unit/context-menu.test.ts` style); Playwright `dist/` + fake LLM; live dev app for screenshots
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Unit `surfaceMenus` + click handler → `launchSkill` with selection ctx; e2e: dispatch `contextMenus.onClicked` via SW evaluate on fixture page → panel shows quoted selection + attribution; sender-trust unit case for forged `SKILL_LAUNCH` | vitest + playwright + emad-live-testing | verification/01-ac01-context-menu/run.log; verification/01-ac01-context-menu/screenshot.png; verification/01-ac01-context-menu/playwright-report.json |
| AC-02 | R2 | V3 | Unit `onInputChanged` suggestions (escape) + `onInputEntered('/translate')` → launch; e2e via SW evaluate | vitest + playwright | verification/02-ac02-omnibox/run.log |
| AC-03 | R2 | V3 | Component test: 5th inline toggle blocked with warning; storage snapshot unchanged | vitest + evidence.py snapshot --expect unchanged | verification/03-ac03-toolbar-cap/run.log; verification/03-ac03-toolbar-cap/db-proof.json |
| AC-04 | R2 | V3 | Unit: `onCommand('skill-slot-1')` → launch bound skill; live: bind Slot 1, trigger command via SW evaluate, screenshot | vitest + emad-live-testing | verification/04-ac04-slot/run.log; verification/04-ac04-slot/screenshot.png |
| AC-05 | R1 | V2 | Unit: restricted URLs → `restricted-page` + notification, no broadcast | vitest | verification/05-ac05-restricted/run.log |
| AC-06 | R1 | V2 | Unit (fake timers): `SKILLS_CHANGED` → menus rebuilt within 1 s | vitest | verification/06-ac06-rebuild/run.log |

## Side gates
- Regression: `tests/unit/context-menu.test.ts`, inline tests (via `tools/test_map.py affected`), full gate.

## Verification Infrastructure Lifecycle
- No change.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
