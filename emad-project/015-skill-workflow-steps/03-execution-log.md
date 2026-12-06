# 015 skill-workflow-steps — Execution Log

Status: COMPLETE
Branch: skills/015-skill-workflow-steps

## Summary
Implemented multi-step workflow skills (`open`, `act`, `extract`, `ask`, `approval`, `skill`) end-to-end across schema/save validation, sequential runner + pause/resume/stop/drift recovery, privacy-preserving top-frame step recorder (`password`/`hidden`/`cc-*` capture exclusion), sidecar run progress + recorder UI, and Options workflow builder tab. Confirmed `manifest.json` already contains `scripting`, `webNavigation`, and `alarms` permissions.

## Key Files Changed
- `ROVAI/src/shared/skills/schema.ts`, `template.ts`, `registry.ts`, `builtins.ts`, `shared/sync/folder.ts`: Added `SkillStepSchema`, `kind: 'workflow'`, `renderStep` (8 KB cap), unknown `{{var}}` validation, and automatic approval insertion before destructive/submit `act` steps.
- `ROVAI/src/shared/ipc/types.ts`, `trust.ts`: Added `RECORDER_START`, `RECORDER_STOP`, `RECORDER_EVENT`, `WORKFLOW_RUN_CONTROL` (only validated `RECORDER_EVENT` added to `CONTENT_ALLOWLIST`).
- `ROVAI/src/background/skills/workflow.ts`, `workflow-steps.ts`, `recorder.ts`, `runtime.ts`, `handlers/skills.ts`, `handlers/chat/ask.ts`, `sw.ts`: Implemented sequential workflow execution, per-step `AgentTask` bounded sub-tasks, approval blocking, failure policies (`stop`/`agent`/`skip`), SW session interruption restore, and self-contained top-frame `executeScript` recorder.
- `ROVAI/src/content/selector.ts`, `recorder.ts`: Implemented priority CSS selector builder (`[data-testid]` > `[aria-label]` > `#id` > CSS path) and capture-time sensitive-field exclusion.
- `ROVAI/src/sidecar/components/SkillRunView.tsx`, `RecorderPanel.tsx`, `SkillPanels.tsx`, `App.tsx`, `hooks/useStreamEvents.ts`, `hooks/useSend.ts`, `hooks/useStudyBridge.ts`, `state/types.ts`, `state/store.ts`, `styles/components.css`: Built live workflow run timeline, failure recovery actions, ghost-danger Stop control, and recorder draft view.
- `ROVAI/src/options/sections/skills/SkillSteps.tsx`, `SkillDetail.tsx`, `SkillsPage.tsx`, `styles/options.css`: Built workflow steps builder with drag/keyboard reorder, Record steps, and Test run triggers.
- `ROVAI/tests/`: Created `invoices.html`, `skills-workflow.test.ts` (E2E), `skills-workflow-schema.test.ts`, `skills-workflow-runner.test.ts`, `selector.test.ts`, `recorder-privacy.test.ts` (500-form V5 property + broken variant), `skill-run-view.test.tsx`, `skill-steps-tab.test.tsx`, and updated `router.test.ts` and `.agents/skills/emad-verify-rovai/SKILL.md`.
