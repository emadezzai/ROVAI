# 015 skill-workflow-steps — Owner Proof

Status: READY

## What you asked for
Let skills run multi-step browser workflows sequentially (`open`, `act`, `extract`, `ask`, `approval`, `skill`), pause before destructive actions with explicit approval, recover cleanly from selector drift, stop immediately on cancel, and record workflow drafts from user clicks without ever capturing passwords or credit-card values.

## What changed
- Added workflow step schema (`SkillStepSchema`, `kind: 'workflow'`), template substitution (`renderStep` with 8 KB value cap), unknown `{{var}}` rejection, and automatic approval insertion before `submit`/`send`/`pay`/`buy`/`delete`/`remove`/`place order` act steps in `shared/skills/schema.ts`, `template.ts`, and `registry.ts`.
- Built sequential workflow engine (`background/skills/workflow.ts`, `workflow-steps.ts`) driving bounded `AgentTask` sub-tasks, `complete()` asks, `requestApproval()` gates, nesting depth limits, Pause/Resume/Stop controls, and SW restart recovery (`restoreInterruptedWorkflows`).
- Built top-frame privacy-filtered step recorder (`content/selector.ts`, `content/recorder.ts`, `background/skills/recorder.ts`); verified `manifest.json` already had `scripting` and `webNavigation` permissions (no new manifest permissions needed).
- Built Sidecar `SkillRunView` + `RecorderPanel` (`SkillPanels.tsx`) and Options `SkillSteps` builder tab (`SkillDetail.tsx`, `SkillsPage.tsx`).

## See it yourself
- 6-Step Sequential Run (`emad-project/015-skill-workflow-steps/verification/01-ac01-run-order/screenshot.png`): shows `Invoice Workflow` completing all 6 steps (`open`, `act`, `extract`, `ask`, `approval`, `act`) with millisecond timings.
- Live Approval Gate (`emad-project/015-skill-workflow-steps/verification/02-ac02-approval/screenshot.png`): pauses at Step 5 showing extracted `overdue` rows and `summary` before executing Step 6.
- Selector Drift Banner (`emad-project/015-skill-workflow-steps/verification/04-ac04-drift/screenshot.png`): stops at Step 2 on missing selector and presents `Let agent find it`, `Show me`, and `Retry`.
- Options Steps Builder (`emad-project/015-skill-workflow-steps/verification/05-ac05-unknown-var/screenshot.png`): displays editable workflow cards, reorder controls, `Record steps`, and `Test run`.

## The proof
- Static & build: `npm run typecheck`, `npm run lint` (0 errors, 171 warnings), and `npm run build` exited 0.
- Unit, component & V5 property tests: 8 Vitest suites (21 tests) passed, including the 500-form seeded recorder privacy test (`recorder-privacy.test.ts`) plus broken-variant failure capture (`broken-variant.log`), and unmodified `agent-loop-formal.test.ts`.
- Real Chromium MV3 E2E (`ROVAI/tests/integration/skills-workflow.test.ts` on local `invoices.html` and `form.html` with `fake-llm.ts`): passed in 11.8s covering ordered execution, approval gate blocking, drift recovery banner, Stop cancellation, and password exclusion during live recording.
- Evidence integrity: all 7 verification directories (`01-ac01-run-order`..`07-ac07-stop`) signed via `tools/evidence.py`.

## How to check it yourself
1. Open Options `#skills`, create or open a `Workflow (steps)` skill, add or reorder steps, and click `Test run` or `Record steps`.
2. In Sidecar, select `/invoice-wf` to inspect step-by-step durations, approval blocking, Pause, Stop, and drift recovery buttons.
3. Run `cd ROVAI && npx playwright test tests/integration/skills-workflow.test.ts --reporter=list`.

## Security
- Recorder privacy check runs inside the top-frame DOM listener before `chrome.runtime.sendMessage`, skipping `type=password`, `type=hidden`, `autocomplete=cc-*`, and iframe `contenteditable` fields so sensitive inputs never leave the page.
- `RECORDER_START`, `RECORDER_STOP`, and `WORKFLOW_RUN_CONTROL` reject content-script senders (`CONTENT_ALLOWLIST` omits them); workflow approval gates are enforced by the runner loop outside LLM instruction control.

## Not verified / risks
- Live service-worker forced termination mid-run across a browser restart is exercised via unit/boot handler wiring (`restoreInterruptedWorkflows`) rather than killing the Chromium SW process mid-flight in Playwright.
