# 020 skill-structured-output — Execution Log

Status: COMPLETE
Branch: skills/020-skill-structured-output

## Summary
Implemented structured table and JSON schema outputs for skills (`skill_output` schema tool, validation with 2-attempt repair loop and mismatch banner fallback, RFC 4180 CSV export with UTF-8 BOM and formula neutralization, downstream skill chaining, Sidecar `SkillTable`, and Options `SkillOutput` builder).

## Key Files Changed
- `ROVAI/src/shared/skills/output.ts`, `schema.ts`, `registry.ts`, `builtins.ts`, `shared/sync/folder.ts`, `shared/storage/schemas.ts`: Added `OutputDefSchema`, `toJsonSchema`, `validateOutput` (2,000-row cap, missing required cell tracking), `toCsv`, `chainTargets`, `serializeChainRows` (64 KB cap), duplicate/invalid column validation, and `MessageSchema.skillOutput`.
- `ROVAI/src/shared/ipc/types.ts`, `background/skills/runtime.ts`, `workflow.ts`, `agent/executor.ts`, `handlers/chat/ask.ts`: Added `MSG.SKILL_OUTPUT`, schema-generated `skill_output` tool injection + scoping, 2-try `isError` repair loop, mismatch fallback broadcast, `skillArgs` forwarding, and validated workflow `extract` outputs.
- `ROVAI/src/sidecar/components/SkillTable.tsx`, `Message.tsx`, `MessageList.tsx`, `App.tsx`, `hooks/useStreamEvents.ts`, `hooks/skillStreamHandlers.ts`, `hooks/useSend.ts`, `hooks/useStudyBridge.ts`, `state/types.ts`, `state/store.ts`, `styles/components.css`: Added `SkillTable` with right-aligned `tabular-nums` numbers, missing cell markers, 50-row window, Copy/Download CSV, `⌘C` TSV copy, mismatch banner, and `"Send to skill…"` menu.
- `ROVAI/src/options/sections/skills/SkillOutput.tsx`, `SkillDetail.tsx`, `SkillsPage.tsx`, `styles/options.css`: Added Structured Output editor and live JSON Schema preview.
- `ROVAI/tests/`: Created `skills-output.test.ts` (unit & Playwright E2E), `skill-table.test.tsx`; updated `skills-settings.test.tsx`, `skills-catalog.test.ts`, and `router.test.ts`.
