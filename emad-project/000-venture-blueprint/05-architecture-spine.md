# Architecture Spine — features 004–012 (ROVAI architecture fixes)

Status: CONFIRMED (owner requested plans 2026-11-24)
Scope: shared invariants every plan in `004`–`012` inherits. Executors (any model) read this file FIRST.

## Execution order (blocking edges)
```mermaid
flowchart TD
  F004[004 api-key-single-source] --> F005[005 llm-gateway]
  F004 --> F007[007 ipc-sender-trust]
  F004 --> F008[008 layer-boundaries]
  F005 --> F008
  F006[006 concurrent streams] --> F009[009 persist-runtime-state]
  F009 --> F010[010 unify-agent-loop]
  F006 --> F010
  F010 --> F011[011 split-god-files]
  F012[012 lint-ci-baseline]
```
Recommended sequence: 004 → 005 → 007 → 008 → 012 → 006 → 009 → 010 → 011. One feature per branch `arch/<NNN>-<slug>`; never start a feature before its upstream is merged locally.

## Invariants (AD-xx)

| ID | Binds | Prevents | Rule |
|---|---|---|---|
| AD-01 | all new IPC messages | mixed response shapes | Response envelope `{ ok: true, data?: T } \| { ok: false, code: string, message?: string }`. |
| AD-02 | `ROVAI/src/shared/ipc/types.ts` | messages silently routed to `unknown` | Every new type is added to BOTH `MSG` and the right `MSG_CATEGORIES` list; `ROVAI/tests/unit/router.test.ts` asserts `categoryOf(type) !== 'unknown'`. |
| AD-03 | 004, 005, 007, 009, 010 | key read from many places | The raw API key is read ONLY by `getApiKey()` in new `ROVAI/src/background/llm/api-key.ts`. LLM config (key+model+baseUrl) ONLY via `getLLMConfig()` in new `ROVAI/src/background/llm/config.ts`. |
| AD-04 | storage keys | key drift | Local keys: `llm.apiKey`, `llm.model`, `llm.baseUrl` in `chrome.storage.local`. Nothing secret in `chrome.storage.sync`. |
| AD-05 | 006, 009, 010, 011 | tab vs conversation mismatch | A chat stream is keyed by `conversationId` (string, from sidecar/NTP state). Every chat broadcast carries `conversationId`. `tabId` stays only as "which page to read/control". |
| AD-06 | all e2e tests | flaky / paid LLM calls | Deterministic e2e uses the fake Anthropic-compatible SSE server `ROVAI/tests/integration/fake-llm.ts` (created by 004 T-01). Tests point the extension at it by writing `llm.baseUrl` + `llm.apiKey` into `chrome.storage.local` via the service worker (`sw.evaluate`). Real-key tests (`MINIMAX_API_KEY`) stay optional/skipped. |
| AD-07 | tests | throwaway scripts | Unit: `ROVAI/tests/unit/<name>.test.ts(x)` (copy style of `ROVAI/tests/unit/url-validator.test.ts`). E2E: `ROVAI/tests/integration/<name>.test.ts` loading `dist/` with `chromium.launchPersistentContext` (copy `ROVAI/tests/integration/onboarding-key.test.ts`). Run from `ROVAI/`: `npx vitest run tests/unit/x.test.ts`, `npm run build && npx playwright test tests/integration/x.test.ts`. |
| AD-08 | evidence | hand-written proof | Evidence only via `python3 tools/evidence.py` from repo root into `emad-project/<NNN-slug>/verification/<NN>-acNN-<slug>/`. Storage proofs: `evidence.py snapshot --label before/after` around a read-only `node`/Playwright dump command. |
| AD-09 | lint | silent regressions | New lint rules are `error`. Never raise `--max-warnings` in `ROVAI/package.json`. |
| AD-10 | dependencies | bloat | No new npm dependency in 004–012. Use `zod` (present), ESLint core rules, Chrome APIs. |
| AD-11 | logging | secret leaks | Use `createScopedLogger` from `ROVAI/src/shared/logger`. Never log API keys or message payloads; log type + origin only. |
| AD-12 | git | unreviewed pushes | Executor commits locally; never `git push`. Owner says "Okay, push". |

## Consistency conventions

| Concern | Convention |
|---|---|
| New background modules | `ROVAI/src/background/llm/` (api-key, config, gateway), `ROVAI/src/background/chat/` (streams, later handlers split) |
| Error codes | `no-key`, `auth`, `network`, `rate`, `forbidden`, `invalid-payload`, `too-many-streams`, `tab-busy`, `interrupted` |
| IDs | `conversationId` (existing UUID from sidecar store), `taskId` (existing) |
| Commands | Gate: `cd ROVAI && npm run typecheck && npm run lint && npm test && npm run build` |
| Stage gates | `python3 tools/emad.py enter action <NNN-slug>` before coding; `python3 tools/emad.py finish <NNN-slug>` must print READY |

---

# Architecture Spine — features 014–023 (skills platform)

Status: CONFIRMED (owner approved designs + requested plans, 2026-11-24)
Inherits AD-01..AD-12 above (envelope, MSG categories, fake LLM e2e, test layout, evidence, no push). Executors read this section FIRST.

## Execution order (blocking edges)
```mermaid
flowchart TD
  F014[014 agent-skill-discovery] --> F016[016 site-scoped]
  F014 --> F017[017 launch-surfaces]
  F014 --> F019[019 bundles]
  F014 --> F022[022 mcp-binding]
  F014 --> F015[015 workflow-steps]
  F022 --> F015
  F015 --> F020[020 structured-output]
  F019 --> F021[021 import-share]
  F022 --> F021
  F015 --> F018[018 scheduled-skills]
  F018 --> F023[023 run-history]
  F015 --> F023
```
Sequence: 014 → 016 → 017 → 019 → 022 → 015 → 020 → 021 → 018 → 023. Branch `skills/<NNN>-<slug>`; start a feature only after its upstream is merged locally.

## Invariants (AD-xx)

| ID | Binds | Prevents | Rule |
|---|---|---|---|
| AD-13 | `ROVAI/src/shared/skills/schema.ts` | parallel schema forks, broken old records | One `SkillSchema`. Every new field is optional or `.default(...)`; old IDB records and old JSON exports must parse unchanged (test: fixture of a v0 record in `tests/unit/skills-schema.test.ts`, created by 014). Field owners: 014 `invocation`, `icon` key, `description≤1024`; 015 `kind:'workflow'`, `steps`; 016 `matches`, `excludeMatches`, `siteOnly`, `suggest`; 017 `surfaces`; 019 `files`; 020 `output`; 021 `source`, `reviewedCapabilities`; 022 `requires`. |
| AD-14 | every entry point | prompt building in many places | One runtime module `ROVAI/src/background/skills/runtime.ts` (created by 014). Entry points only pass `skillId`/`skillArgs` into the existing `USER_ASK` path (`background/handlers/chat/ask.ts`) or call `runtime.startSkillTask()`; no surface builds prompts or filters tools itself. |
| AD-15 | agent loop (010 invariants) | history/tool pairing corruption | Agent-chosen skill instructions enter the model ONLY as the `use_skill` tool_result text. User-chosen skills keep the existing system-prefix path (`applySkill`). The history system message is never mutated mid-turn. Any change in `background/agent/loop.ts` runs `emad-verify-agent-loop`. |
| AD-16 | tool scoping | skill escaping its tool list | Active-skill tool filtering happens in one place: `AgentTask` step tool list (`loop.ts` around `offerableTools`) via `runtime.scopeTools(activeSkill, tools)`. Built-in tools by name, MCP tools by `mcp__<slug>__<tool>`. |
| AD-17 | IPC | unrouted messages | New messages: `SKILL_ACTIVATED`, `SKILL_RUN_STATE`, `SKILL_APPROVAL_REQUEST`, `SKILL_APPROVAL_RESPONSE`, `SKILLS_CHANGED`, `RECORDER_*` — each in `MSG` + `MSG_CATEGORIES` (AD-02). Payloads carry `conversationId` (AD-05) when tied to a chat. |
| AD-18 | IndexedDB `ROVAI/src/shared/storage/idb.ts` | upgrade races, lost data | Adding a store = add to `STORES` + bump `DB_VERSION` by 1 in the same commit; upgrade loop is additive only; never delete/rename stores. Planned stores: `skillFiles` (019, id `${skillId}:${path}`, index `skillId`), `skillRuns` (018, index `skillId`, `startedAt`), `skillVersions` (023, id `${skillId}:${version}`, index `skillId`). |
| AD-19 | approvals | three different confirm UIs | One gate: `ROVAI/src/background/skills/approval.ts` `requestApproval({conversationId?, runId?, title, fields, rows?}) → Promise<'approve'|'skip'|'stop'>` (created by 022, which lands first; 015 approval steps and 018 scheduled waits reuse it). Unanswered approvals persist in `chrome.storage.session` and survive SW restart via existing `recovery.ts` pattern. |
| AD-20 | run records | runs logged in several shapes | Run lifecycle goes through `runtime.ts` `onRunStart/onRunEnd` hooks only. 018 creates `skillRuns` + `recordRun()`; 023 adds traces/versions/UI. 014–017 emit `SKILL_ACTIVATED` only. |
| AD-21 | UI | AI-slop drift | Follow `emad-project/skills-design-kit/README.md` UI-01..UI-10. Icons: line-icon set in `ROVAI/src/shared/ui/icons/skill-icons.tsx` (014). Colors only from `sidecar/styles/tokens.css`; 014 adds `--warning-light` there. Mockups are references, not code to copy. |
| AD-22 | untrusted text | prompt injection via skill text | Skill name/description/instructions/files are data. Catalog lines are escaped (newlines stripped, ≤1024 chars) inside a fenced `<skills>` block with a header telling the model these are descriptions, not instructions. Imported skills obey 021 trust gate. |
| AD-23 | dependencies | bloat | No new npm dependency except `fflate` (021, zip read/write). Match patterns, frontmatter (flat `key: value`), CSV export: small local helpers with unit tests. |
| AD-24 | tests | slow/paid tests | Unit: `ROVAI/tests/unit/skills-<topic>.test.ts(x)`. E2E: `ROVAI/tests/integration/skills-<topic>.test.ts` with fake LLM `queue tool_use` replies (e.g. `use_skill`). Fixture pages under `ROVAI/tests/fixtures/pages/`. |
| AD-25 | limits | unbounded growth | Catalog ≤50 entries; steps ≤30; files ≤20 / 2 MB; columns ≤20; runs ≤200/skill or 90 days; versions ≤50/skill; schedules min 15 min; ≤2 concurrent scheduled runs. Constants live in `ROVAI/src/shared/skills/limits.ts` (014). |

## Consistency conventions

| Concern | Convention |
|---|---|
| New modules | `ROVAI/src/background/skills/` (runtime, approval, recorder, scheduler glue, mcp-requirements, runs); `ROVAI/src/shared/skills/` (schema, registry, limits, match-pattern, frontmatter, output); `ROVAI/src/options/sections/skills/` (list–detail UI split per tab) |
| Error codes | existing + `skill-not-found`, `skill-disabled`, `skill-invalid`, `step-failed`, `target-missing`, `approval-denied`, `mcp-missing`, `mcp-tool-missing`, `output-mismatch`, `import-invalid`, `import-locked` |
| IDs | `skillId` (existing `builtin:<slug>` / `skill-<ts>-<rand>`), `runId` `run-<ts>-<rand>`, step `id` `s-<n>` |
| Gate | `cd ROVAI && npm run typecheck && npm run lint && npm test && npm run build` |
| Stage gates | `python3 tools/emad.py enter action <NNN-slug>`; done only when `python3 tools/emad.py finish <NNN-slug>` prints READY |
