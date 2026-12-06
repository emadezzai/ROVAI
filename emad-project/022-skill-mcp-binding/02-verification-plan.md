# 022 skill-mcp-binding — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest with a fake MCP client (registry entries stubbed); Playwright `dist/` + fake LLM + local fake Streamable-HTTP MCP server fixture (create `ROVAI/tests/integration/fake-mcp.ts`, 3 read + 1 write tool)
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | e2e: skill requires fake server not added → lock card, fake LLM receives no request; screenshot | playwright + emad-live-testing | verification/01-ac01-lock/run.log; verification/01-ac01-lock/screenshot.png; verification/01-ac01-lock/playwright-report.json |
| AC-02 | R3 | V4 | Unit `scopeTools` + e2e: fake LLM request body lists only 3 declared `mcp__` tools in chat and agent paths; interrogate undeclared-tool brief | vitest + playwright + emad-interrogate | verification/02-ac02-scope/run.log; verification/02-ac02-scope/interrogate.md |
| AC-03 | R3 | V4 | e2e: fake LLM calls write tool → approval card with fields; fake MCP server receives call only after approve; decline path sends nothing; interrogate approval-bypass brief (forged response from content script) | playwright + emad-live-testing + emad-interrogate | verification/03-ac03-confirm/run.log; verification/03-ac03-confirm/screenshot.png; verification/03-ac03-confirm/interrogate.md |
| AC-04 | R3 | V4 | e2e: tick "Don't ask again" → storage snapshot shows pre-approval; second run calls without card | playwright + evidence.py snapshot + emad-interrogate | verification/04-ac04-preapprove/run.log; verification/04-ac04-preapprove/db-proof.json; verification/04-ac04-preapprove/interrogate.md |
| AC-05 | R3 | V4 | Unit: runner invoked with `trigger:'schedule'` routes write to `requestApproval` and waits (no auto-approve) — full scheduled e2e lands in 018 | vitest + emad-interrogate | verification/05-ac05-scheduled/run.log; verification/05-ac05-scheduled/interrogate.md |
| AC-06 | R2 | V3 | Unit `checkRequirements` drift; e2e: fake server drops a tool → drift banner | vitest + playwright | verification/06-ac06-drift/run.log; verification/06-ac06-drift/screenshot.png |

## Side gates
- Regression: MCP tests (`python3 tools/test_map.py affected`), `agent-loop-formal`, full gate.

## Verification Infrastructure Lifecycle
- Update `.agents/skills/emad-verify-rovai/SKILL.md`: document `fake-mcp.ts` fixture.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
