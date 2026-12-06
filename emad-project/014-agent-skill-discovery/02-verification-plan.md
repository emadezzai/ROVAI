# 014 agent-skill-discovery — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest; Playwright with `dist/` + fake LLM (`tests/integration/fake-llm.ts`, queued `use_skill` tool_use); live dev app via `python3 tools/devloop.py start`
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R3 | V4 | Unit: catalog contains eligible line, `use_skill` returns instructions, tool_use/tool_result paired; e2e: fake LLM replies `use_skill{slug:'release-notes'}` then text → attribution visible before first token; agent-loop invariants suite; interrogate prompt-injection brief on catalog block | vitest + playwright + emad-verify-agent-loop + emad-interrogate + emad-live-testing | verification/01-ac01-agent-picks/run.log; verification/01-ac01-agent-picks/screenshot.png; verification/01-ac01-agent-picks/playwright-report.json; verification/01-ac01-agent-picks/interrogate.md |
| AC-02 | R3 | V4 | Unit: invocation `user` skill absent from catalog and `use()` rejects it; e2e `/slug` still applies it | vitest + playwright + emad-interrogate | verification/02-ac02-user-only/run.log; verification/02-ac02-user-only/interrogate.md |
| AC-03 | R2 | V3 | e2e: Change → "No skill" reruns same question without skill block (fake LLM records request), previous answer collapsed | playwright + emad-live-testing | verification/03-ac03-change/run.log; verification/03-ac03-change/screenshot.png; verification/03-ac03-change/playwright-report.json |
| AC-04 | R1 | V2 | Unit: 64 eligible → 50 in documented order, `overflow=14`; component test renders overflow banner | vitest | verification/04-ac04-catalog-cap/run.log |
| AC-05 | R2 | V3 | Component test + live: save with 12-char description and "You and the agent" blocked, focus on field; IDB snapshot before/after unchanged | vitest + emad-live-testing + evidence.py snapshot --expect unchanged | verification/05-ac05-validation/run.log; verification/05-ac05-validation/screenshot.png; verification/05-ac05-validation/db-proof.json |
| AC-06 | R2 | V3 | Unit: `use()` on deleted skill returns unavailable text + event; e2e: delete skill between queue items → warning banner, turn completes | vitest + playwright | verification/06-ac06-removed/run.log; verification/06-ac06-removed/screenshot.png |
| AC-07 | R1 | V2 | Unit: `iconKey('📄')==='doc-text'`; component test: SlashMenu/Options render no emoji (regex `\p{Extended_Pictographic}` on DOM text); screenshot of slash menu | vitest + emad-live-testing | verification/07-ac07-icons/run.log; verification/07-ac07-icons/screenshot.png |
| AC-08 | R3 | V4 | e2e agent task (`handlers/agent.ts` path) with fake LLM `use_skill` → attribution in task panel; tools-scoped skill: fake LLM calls out-of-scope tool → rejected; agent-loop invariants | playwright + emad-verify-agent-loop + emad-interrogate | verification/08-ac08-agent-path/run.log; verification/08-ac08-agent-path/interrogate.md |

## Side gates
- Regression: `cd ROVAI && npm run verify` (or typecheck+lint+test+build) — all green; `tests/unit/skills.test.ts` and `agent-loop-formal.test.ts` unmodified except new cases.
- Perf: catalog budget asserts in `skills-catalog.test.ts`.

## Verification Infrastructure Lifecycle
- Update `.agents/skills/emad-verify-rovai/SKILL.md`: add `skills-*` unit + integration globs to the feature route list.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
