# 014 agent-skill-discovery — Execution Log

## Requirement Traceability Matrix

| Requirement / AC | User Action | UI / State | API / IPC | Auth / Validation | Service / Domain | DB / External | Result / Feedback | Test Seam | Principles Applied | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| AC-01 (Agent picks skill) | Plain prompt in Sidecar | `SkillAttribution` renders before first token | `MSG.USER_ASK` → `MSG.SKILL_ACTIVATED` | `buildSkillCatalog` fences `<skills>` + strips newlines | `skills/runtime.ts` `use_skill` dispatch in `executor.ts` | `skills` IDB + `skills.recent` | Attribution line + activity + streamed answer | `skills-catalog.test.ts`, `chat-tool-loop.test.ts`, `skills-agent-picks.test.ts` | `foundational-thinking`, `boundary-discipline`, `prove-it-works` | PASS |
| AC-02 (User-only skill) | User sets `invocation: 'user'` or uses `/slug` | Slash menu shows `manual`; hidden from agent | `applySkill` on explicit `skillId` | `buildSkillCatalog` + `runtime.use` reject `user` | `shared/skills/catalog.ts`, `runtime.ts` | `skills` IDB | `/slug` runs skill; plain prompt excludes it | `skills-catalog.test.ts`, `skills.test.ts`, `skills-agent-picks.test.ts` | `boundary-discipline`, `test-behavior-not-implementation` | PASS |
| AC-03 (Change rerun) | Click Change → "No skill" or another skill | `SkillAttribution` override menu, `COLLAPSE_MESSAGE` | `USER_ASK` with `explicitNoSkill` + `replaceTurnOf` | `ask.ts` omits catalog when `explicitNoSkill` | `useSend.ts`, `ask.ts` | `chatHistory` pops replaced pair | Previous answer collapsed; new answer streams | `skill-attribution.test.tsx`, `skills-agent-picks.test.ts` | `experience-first`, `make-operations-idempotent` | PASS |
| AC-04 (Catalog cap) | >50 eligible skills | `SkillsPage` overflow banner | — | Cap 50 entries / 4000 tokens | `buildSkillCatalog` sort (recent 7d → name) | `skills.recent` | Overflow count shown in Options | `skills-catalog.test.ts`, `skills-settings.test.tsx` | `laziness-protocol`, `explain-the-number` | PASS |
| AC-05 (Save validation) | Save agent skill with <40 char desc | `SkillDetail` inline error + focus | — | `SkillValidationError` in `saveSkill` | `shared/skills/registry.ts` | IDB unchanged on error | Focus moves to description field | `skills-schema.test.ts`, `skills-settings.test.tsx`, `skills-agent-picks.test.ts` | `boundary-discipline`, `experience-first` | PASS |
| AC-06 (Deleted mid-turn) | Skill deleted while turn runs | `SkillAttribution` warning banner | `SKILL_ACTIVATED { status: 'unavailable' }` | `runtime.use` re-fetches via `getSkill` | `skills/runtime.ts` | `skills` IDB lookup | Warning banner + default assistant completes | `skills-catalog.test.ts`, `skill-attribution.test.tsx`, `skills-agent-picks.test.ts` | `fix-root-causes`, `prove-it-works` | PASS |
| AC-07 (Line icons) | Open SlashMenu or Options › Skills | `SkillIcon` SVG (`1.6px` stroke) | — | `iconKey()` maps emoji → `doc-text` | `shared/skills/icons.ts`, `skill-icons.tsx` | Stored emoji unmigrated on disk | Zero emoji rendered in UI | `skills-schema.test.ts`, `skills.test.ts`, `skills-agent-picks.test.ts` | `laziness-protocol`, `experience-first` | PASS |
| AC-08 (Agent loop path) | `START_AGENT` / subagent runs | `TasksPanel` shows active skill | `AgentTask` `skill_activated` broadcast | `scopeTools` + `ToolExecutor` `allowedTools` | `loop.ts`, `executor.ts`, `handlers/agent.ts` | `skills` IDB | Out-of-scope tool rejected; `agent-loop-formal` green | `agent-loop-formal.test.ts`, `skills-agent-picks.test.ts` | `model-the-domain`, `prove-it-works` | PASS |

## Task Card Execution State

- `T-01`: `DONE` — `ROVAI/src/shared/skills/limits.ts`, `icons.ts`, `schema.ts`, `registry.ts`, `builtins.ts`, `ROVAI/src/shared/ui/icons/skill-icons.tsx`, `ROVAI/src/sidecar/styles/tokens.css`, `ROVAI/tests/unit/skills-schema.test.ts`
- `T-02`: `DONE` — `ROVAI/src/shared/skills/catalog.ts`, `ROVAI/src/background/skills/runtime.ts`, `ROVAI/src/shared/ipc/types.ts`, `ROVAI/tests/unit/skills-catalog.test.ts`, `ROVAI/tests/unit/router.test.ts`
- `T-03`: `DONE` — `ROVAI/src/background/agent/types.ts`, `executor.ts`, `loop.ts`, `state.ts`, `ROVAI/src/background/chat/agent-adapter.ts`, `ROVAI/src/background/handlers/chat/ask.ts`, `ROVAI/src/background/handlers/agent.ts`, `ROVAI/tests/unit/chat-tool-loop.test.ts`, `ROVAI/tests/integration/skills-agent-picks.test.ts`
- `T-04`: `DONE` — `ROVAI/src/sidecar/components/SkillAttribution.tsx`, `Message.tsx`, `StreamingMessage.tsx`, `MessageList.tsx`, `AgentActivity.tsx`, `TasksPanel.tsx`, `ROVAI/src/sidecar/state/{types,store}.ts`, `ROVAI/src/sidecar/hooks/{useStreaming,useStreamEvents,useSend,useStudyBridge}.ts`, `ROVAI/src/sidecar/App.tsx`, `ROVAI/tests/unit/skill-attribution.test.tsx`
- `T-05`: `DONE` — `ROVAI/src/sidecar/components/SlashMenu.tsx`, `MessageInput.tsx`, `CommandPalette.tsx`, `ROVAI/src/sidecar/hooks/useSkills.ts`, `ROVAI/src/sidecar/styles/components.css`, `ROVAI/tests/unit/skills.test.ts`
- `T-06`: `DONE` — `ROVAI/src/options/sections/skills/{SkillsPage,SkillList,SkillDetail}.tsx` (deleted legacy `Skills.tsx`), `ROVAI/src/options/App.tsx`, `ROVAI/src/options/styles/options.css`, `ROVAI/tests/unit/skills-settings.test.tsx`
- `T-07`: `DONE` — `.agents/skills/emad-verify-rovai/SKILL.md` updated, full guards/V1–V4/review/security/finish completed.

## Ponytail Anti-Bloat Log

- Deleted legacy `ROVAI/src/options/sections/Skills.tsx` (372 lines) upon splitting into `options/sections/skills/*`.
- Shared `buildSkillCatalog` in `ROVAI/src/shared/skills/catalog.ts` reused by background `runtime.ts` and UI `SkillsPage`/`SkillDetail`, avoiding duplicate catalog formatting/token-budget code and satisfying `no-restricted-imports` layer boundary lint.
- Extracted `buildAgentSkillConfig` helper in `ROVAI/src/background/handlers/agent.ts` across all 3 `AgentTask` spawn sites (`net: -21 lines cut`).
- `ponytail:` debt markers: `0 markers, 0 with no trigger. Clean ledger.`
