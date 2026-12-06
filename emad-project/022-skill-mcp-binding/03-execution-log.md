# 022 skill-mcp-binding — Execution Log

Status: COMPLETE
Branch: skills/022-skill-mcp-binding

## Summary
Implemented skill-to-MCP server binding, declared-tool scoping, read/write classification, inline write confirmation with forged-sender protection and `"Don't ask again"` pre-approvals, pre-run lock cards (`SKILL_RUN_STATE`), and Options Connections/Drift management across `022-skill-mcp-binding`.

## Key Files Changed
- `ROVAI/src/shared/skills/schema.ts`, `builtins.ts`, `shared/sync/folder.ts`: Added `requires.mcp` server and per-tool read/write classification schema.
- `ROVAI/src/shared/ipc/types.ts`: Added `MSG.SKILL_APPROVAL_REQUEST`, `MSG.SKILL_APPROVAL_RESPONSE`, and `MSG.SKILL_RUN_STATE` under `skills` (excluded from `CONTENT_ALLOWLIST`).
- `ROVAI/src/background/mcp/client.ts`, `registry.ts`: Retained `McpToolDef.annotations` and added `toolMeta()` / `serverSlug()`.
- `ROVAI/src/background/skills/approval.ts`: Shared approval gate (`requestApproval`, `resolveApproval`, `restorePendingApprovals`, `isPreApproved`, `addPreApproved`, `clearPreApproved`).
- `ROVAI/src/background/skills/mcp-requirements.ts`: Requirement evaluator (`checkRequirements`) and `toolClass` precedence (`author > readOnlyHint > write default`).
- `ROVAI/src/background/skills/runtime.ts`, `handlers/chat/ask.ts`, `agent/executor.ts`, `agent/loop.ts`: Loaded persisted MCP configs before requirement checks, emitted `SKILL_RUN_STATE` lock events, scoped `mcp__*` defs strictly to declared tools, and enforced write approval gating inside `ToolExecutor`.
- `ROVAI/src/background/handlers/skills.ts`, `sw.ts`: Routed `SKILL_APPROVAL_RESPONSE` and restored pending approvals on SW boot.
- `ROVAI/src/sidecar/App.tsx`, `state/types.ts`, `state/store.ts`, `hooks/useStreamEvents.ts`, `components/AgentQuestion.tsx`, `components/SkillLockCard.tsx`, `components/AgentActivity.tsx`, `styles/components.css`: Added `ApprovalCard`, `SkillLockCard`, and friendly `mcp__` activity labels.
- `ROVAI/src/options/sections/skills/SkillConnections.tsx`, `SkillDetail.tsx`, `SkillsPage.tsx`, `options/sections/Mcp.tsx`, `options/styles/options.css`: Added Connections binding/drift panel and `#mcp?catalog=` prefill.
- `ROVAI/tests/`: Added `fake-mcp.ts`, `skills-mcp.test.ts` (E2E), `skills-approval.test.ts`, `skills-mcp.test.ts` (unit), `skill-connections.test.tsx`, plus router and `chat-tool-loop` coverage; documented `fake-mcp.ts` in `.agents/skills/emad-verify-rovai/SKILL.md`.
