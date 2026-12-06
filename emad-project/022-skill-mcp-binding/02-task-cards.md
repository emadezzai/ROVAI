# 022 skill-mcp-binding — Task Cards

Requires 014 DONE. `python3 tools/emad.py enter action 022-skill-mcp-binding`. Branch `skills/022-skill-mcp-binding`. Commit after every card.

- [x] T-01 Approval gate (shared foundation, AD-19); depends on: 014; references: AC-03, AC-05.
  - Implementation: new `ROVAI/src/background/skills/approval.ts`; `MSG.SKILL_APPROVAL_REQUEST/RESPONSE` in `shared/ipc/types.ts` (+categories); sender check; session persistence + restore at SW start (pattern of `background/recovery.ts`); `ApprovalCard` variant in `ROVAI/src/sidecar/components/AgentQuestion.tsx`.
  - Test: create `ROVAI/tests/unit/skills-approval.test.ts` (approve/skip/stop, abort, forged sender, restore after restart); update `ROVAI/tests/unit/router.test.ts`.
  - Verify: V4 unit + interrogate → `verification/05-ac05-scheduled/`.

- [x] T-02 Requirements + schema + annotations; depends on: T-01; references: D-03, D-05, AC-01, AC-06.
  - Implementation: `requires` schema; `ROVAI/src/background/mcp/client.ts` keep `annotations`; `registry.ts` `toolMeta()`; new `ROVAI/src/background/skills/mcp-requirements.ts`.
  - Test: create `ROVAI/tests/unit/skills-mcp.test.ts` (missing/signIn/drift, toolClass precedence).
  - Verify: V2.

- [x] T-03 Scoping + write confirmation in loop; depends on: T-02; references: D-02, D-04, AC-02, AC-03, AC-04.
  - Implementation: `runtime.scopeTools` adds declared MCP tools (chat path too); `ROVAI/src/background/agent/executor.ts` write gate + pre-approval read; `runtime` pre-run check emits `SKILL_RUN_STATE{state:'locked'}`.
  - Test: create `ROVAI/tests/integration/fake-mcp.ts` and `ROVAI/tests/integration/skills-mcp.test.ts`; update `ROVAI/tests/unit/chat-tool-loop.test.ts`; `agent-loop-formal.test.ts` unmodified green.
  - Verify: V4 + `emad-verify-agent-loop` + interrogate → `verification/02-ac02-scope/`, `verification/03-ac03-confirm/`, `verification/04-ac04-preapprove/`.

- [x] T-04 UI: Connections, lock card, activity prefix; depends on: T-02; references: D-01, AC-01, AC-06.
  - Implementation: new `ROVAI/src/options/sections/skills/SkillConnections.tsx`; new `ROVAI/src/sidecar/components/SkillLockCard.tsx`; `AgentActivity.tsx` label; Options MCP hash prefill in `options/sections/Mcp.tsx`.
  - Test: create `ROVAI/tests/unit/skill-connections.test.tsx`.
  - Verify: V3 live → `verification/01-ac01-lock/`, `verification/06-ac06-drift/`.

- [x] T-05 Quality gate & pre-push; depends on: T-01..T-04; references: all ACs.
  - Implementation: update `.agents/skills/emad-verify-rovai/SKILL.md` (fake-mcp); full `emad-03-action` chain incl. security gate; `03-verification-report.md`; `python3 tools/emad.py finish 022-skill-mcp-binding` READY; `04-owner-proof.md`. No push without "Okay, push".
