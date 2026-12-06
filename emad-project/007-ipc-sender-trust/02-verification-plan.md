# 007 ipc-sender-trust — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — Playwright temp profiles, local fixture pages
- UI impact: NO — no visual change; flows re-verified by e2e (AC-02, AC-06)

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R3 | V4 | Unit `gateMessage` matrix (every non-allowlisted category from content → forbidden; same from extension → ok) + e2e: content-world `chrome.runtime.sendMessage({type:'SETTINGS_API_KEY_SET'})` via `page.evaluate` in isolated world (use `sw.evaluate` → `chrome.scripting.executeScript({world:'ISOLATED'})`) → forbidden, storage unchanged; interrogate probes | vitest + emad-interrogate | verification/01-ac01-forbidden/run.log; verification/01-ac01-forbidden/db-proof.json |
| AC-02 | R2 | V3 | E2E existing flows: `tests/integration/inline-action.test.ts`, `selection.test.ts`, `yt-chapters.test.ts`, `overlay-pause.test.ts` green; new test: synthetic `.click()` on injected study button sends nothing | emad-verify-rovai / emad-live-testing | verification/02-ac02-flows/run.log; verification/02-ac02-flows/playwright-report.json |
| AC-03 | R3 | V4 | Unit: malformed payload per allowlisted type → invalid-payload, handler spy not called; interrogate: boundary sizes | vitest + emad-interrogate | verification/03-ac03-payload/run.log |
| AC-04 | R2 | V3 | Unit on sw listener: content msg from tab 2 leaves `state.sidecarTabId`=1; readback | vitest | verification/04-ac04-sidecar-tab/run.log; verification/04-ac04-sidecar-tab/state-after.txt |
| AC-05 | R3 | V4 | Unit: `START_AGENT` with payload.apiKey='evil' → AgentTask constructed with stored key; e2e with fake LLM asserts header key | vitest + emad-interrogate | verification/05-ac05-no-key-injection/run.log |
| AC-06 | R2 | V3 | Build, assert manifest fields; load extension and run `overlay-show.test.ts` | emad-verify-rovai | verification/06-ac06-manifest/run.log; verification/06-ac06-manifest/playwright-report.json |

## Risk Rationale
- AC-01, AC-03, AC-05 → R3: trust boundary / privilege (D-01..D-04).
- AC-02, AC-04, AC-06 → R2: user-visible flows and manifest surface.

## Side Gates
| AC | Gate | Detail |
|---|---|---|
| AC-02 | regression | full `npx playwright test` subset touching content scripts, baseline vs head |
| AC-01 | environment | isolated-world injection only into local fixture pages |

## Verification Infrastructure Lifecycle
- Project verification skill: `.agents/skills/emad-verify-rovai/SKILL.md` (existing; T-05 adds "content-sender probe" recipe)

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
