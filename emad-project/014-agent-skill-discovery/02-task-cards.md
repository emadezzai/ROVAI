# 014 agent-skill-discovery — Task Cards

Read first: spine (014–023 section), design, `02-architecture.md`. `python3 tools/emad.py enter action 014-agent-skill-discovery`. Branch `skills/014-agent-skill-discovery`. Commit after every card.

- [x] T-01 Schema + limits + icons (foundation); depends on: —; references: D-03, D-06, AC-05, AC-07.
  - Implementation: `ROVAI/src/shared/skills/schema.ts` (`invocation`, `description≤1024`, `icon` key, arch §5); new `ROVAI/src/shared/skills/limits.ts` (AD-25 constants); `iconKey()`; `saveSkill` validation in `shared/skills/registry.ts`; `builtins.ts` icons → keys, descriptions rewritten to ≥40 chars "what + when"; new `ROVAI/src/shared/ui/icons/skill-icons.tsx`; `--warning-light` in `sidecar/styles/tokens.css`.
  - Test: create `ROVAI/tests/unit/skills-schema.test.ts` (v0 record fixture parses, defaults, iconKey, validation error).
  - Verify: V2 — `python3 tools/evidence.py run --dir emad-project/014-agent-skill-discovery/verification/07-ac07-icons --name run -- "cd ROVAI && npx vitest run tests/unit/skills-schema.test.ts"`.

- [x] T-02 Runtime: catalog, use_skill, scoping; depends on: T-01; references: D-02, D-04, AC-01, AC-02, AC-04, AC-06.
  - Implementation: new `ROVAI/src/background/skills/runtime.ts` (arch §4); `MSG.SKILL_ACTIVATED` in `ROVAI/src/shared/ipc/types.ts` + `MSG_CATEGORIES`.
  - Test: create `ROVAI/tests/unit/skills-catalog.test.ts` (eligibility, order, cap/overflow, escape/injection, token budget, `use()` success/unavailable, `scopeTools`); update `ROVAI/tests/unit/router.test.ts` (category of new MSG).
  - Verify: V2 → `verification/04-ac04-catalog-cap/run.log`.

- [x] T-03 Wire into AgentTask (chat + agent paths); depends on: T-02; references: D-02, AC-01, AC-02, AC-08.
  - Implementation: `AgentTaskOptions.skillRuntime` (`background/agent/types.ts`); `loop.ts` step tool list → `scopeTools(...)`, model switch after `use_skill`; `executor.ts` dispatch `use_skill` → runtime (before `execute`); `background/handlers/chat/ask.ts` builds catalog unless `skillId` given; `background/handlers/agent.ts` (3 `new AgentTask` sites) builds catalog.
  - Test: update `ROVAI/tests/unit/chat-tool-loop.test.ts` (use_skill round trip, pairing), `ROVAI/tests/unit/agent-loop-formal.test.ts` must stay green unmodified; create `ROVAI/tests/integration/skills-agent-picks.test.ts` (fake LLM queue `use_skill` then text; chat + agent task).
  - Verify: V4 — run `emad-verify-agent-loop`; evidence `verification/01-ac01-agent-picks/` and `verification/08-ac08-agent-path/`; `emad-interrogate` brief: "make the model run a user-only skill or a tool outside a tools-scoped skill; inject instructions via a description".

- [x] T-04 Sidecar attribution + Change rerun; depends on: T-03; references: D-05, AC-01, AC-03, AC-06.
  - Implementation: new `ROVAI/src/sidecar/components/SkillAttribution.tsx`; store `skillByTurn` + `collapsed` flag (`sidecar/state/store.ts`, `types.ts`); `Message.tsx` renders it; `useSend.ts` rerun with `replaceTurnOf` / `explicitNoSkill`; `ask.ts` honours `explicitNoSkill` (no catalog).
  - Test: create `ROVAI/tests/unit/skill-attribution.test.tsx` (copy style of `ROVAI/tests/unit/suggestion-chips.test.tsx`); extend `skills-agent-picks.test.ts` with Change flow.
  - Verify: V3 live (`python3 tools/devloop.py start`; `python3 tools/evidence.py screenshot --cdp`) → `verification/03-ac03-change/`, `verification/06-ac06-removed/`.

- [x] T-05 Slash menu v2; depends on: T-01; references: D-01, AC-02, AC-07.
  - Implementation: `ROVAI/src/sidecar/components/SlashMenu.tsx` (sections, mono slug, `manual`/`tools` column, no-match create row, hide `invocation==='agent'`), styles in `sidecar/styles/components.css` (`.slash-*`, no emoji spans).
  - Test: update `ROVAI/tests/unit/skills.test.ts` (`filterSkills` excludes agent-only; sections).
  - Verify: V2 + screenshot → `verification/07-ac07-icons/screenshot.png`.

- [x] T-06 Options list–detail; depends on: T-01, T-02; references: D-01, D-03, D-04, AC-04, AC-05.
  - Implementation: split `ROVAI/src/options/sections/Skills.tsx` → `ROVAI/src/options/sections/skills/SkillsPage.tsx`, `SkillList.tsx`, `SkillDetail.tsx`; keep export/import buttons working; "What the agent sees" preview; overflow banner; all 8 states from design §5; `options/App.tsx` import path.
  - Test: create `ROVAI/tests/unit/skills-settings.test.tsx` (tabs/filter, validation focus, overflow banner) — note: `test_map.py` suggests a wrong `ROVAI/ROVAI/...` path; use the project convention instead.
  - Verify: V3 live + IDB snapshot `--expect unchanged` on blocked save → `verification/05-ac05-validation/`.

- [x] T-07 Quality gate & pre-push; depends on: T-01..T-06; references: all ACs.
  - Implementation: update `.agents/skills/emad-verify-rovai/SKILL.md` (skills globs); full `emad-03-action` chain (clean-code-guard, ponytail, test-guard, verification, live-testing, interrogate, code-review, review, security gate); `03-verification-report.md` with `## Tests Added or Updated`; `python3 tools/emad.py finish 014-agent-skill-discovery` READY; `04-owner-proof.md`. No push without "Okay, push".
