# 014 agent-skill-discovery — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25 (`000-venture-blueprint/05-architecture-spine.md`). Reverse required: NO.

## 1. Current → target
Verified 2026-11-24:
- Chat and agent both run `AgentTask` (`background/agent/loop.ts`). Chat builds it in `background/handlers/chat/ask.ts:323`; skills apply only when `payload.skillId` is set (`ask.ts:244`, `applySkill`).
- Step tools are chosen per step in `loop.ts` (~L427: `customTools` or `BROWSER_TOOLS + mcpRegistry.toolDefs()`, then `offerableTools`). Special tools are dispatched in `background/agent/executor.ts` (~L61, `spawn_subagent`, `mcp__*`).
- Sidecar sends `MSG.USER_ASK` from `sidecar/hooks/useSend.ts:167`; the user message carries `skill {slug,name,icon}` (`useSend.ts:102`) rendered as a chip in `Message.tsx:169`.

```mermaid
flowchart LR
  ASK[ask.ts / handlers/agent.ts] -->|skills list, url| RT[skills/runtime.ts\nbuildCatalog · useSkillTool · scopeTools]
  RT --> SP[system prompt + <skills> block]
  RT --> TL[use_skill tool def]
  LOOP[AgentTask step] -->|tool_use use_skill| EX[executor special-case]
  EX --> RT
  RT -->|tool_result = instructions| LOOP
  RT -->|activeSkill| LOOP
  RT -->|SKILL_ACTIVATED| SC[sidecar attribution line]
```

## 2. Caller usage sketch
```ts
// ask.ts (chat) and handlers/agent.ts (agent) — same 3 lines
const skills = await listSkills();
const cat = buildCatalog(skills, { url: pageUrl, explicitSkillId: skillId });
const task = new AgentTask({ ...opts, systemPrompt: systemPrompt + cat.block, tools: [...tools, ...cat.tools], skillRuntime: cat.runtime });

// loop.ts step
const tools = scopeTools(this.skillRuntime?.active ?? null, await offerableTools(allTools));

// executor.ts dispatch
name === USE_SKILL ? await ctx.skillRuntime.use(args, { conversationId, emit }) : ...
```

## 3. Candidates
| | A: catalog + `use_skill` tool (progressive) | B: pre-route with a classifier call before the turn |
|---|---|---|
| Prompt cost | names+descriptions only | full skill only, but extra LLM round trip every turn |
| Agent can switch mid-task | yes | no |
| Fits loop invariants (010) | tool_use/tool_result pair, no history mutation | needs pre-turn hook |
| Red flags | none | extra latency on every turn, second model call to maintain |
Winner: **A** (D-02). Principles: deep module (runtime hides catalog/order/scoping), one seam (AD-14), no history mutation (AD-15).

## 4. Module contract — `ROVAI/src/background/skills/runtime.ts` (new)
```ts
export const USE_SKILL = 'use_skill';
export interface SkillRuntime { active: Skill | null; use(args: { slug: string; reason?: string }, io: { conversationId?: string; emit(e: SkillActivated): void }): Promise<string>; }
export function buildCatalog(skills: Skill[], ctx: { url?: string; explicitSkillId?: string; recent?: Record<string, number> }):
  { block: string; tools: ToolDefinition[]; runtime: SkillRuntime; overflow: number };
export function scopeTools(active: Skill | null, tools: ToolDefinition[]): ToolDefinition[];
```
- `buildCatalog`: eligible = `enabled && invocation !== 'user' && toolsAvailable` (design R2); order = `ctx.rank` hook (016 adds site rank) → recent (last 7 days, from `chrome.storage.local['skills.recent']`) → name; cap `LIMITS.catalog = 50`; `block` = fenced `<skills>` section (AD-22). Empty eligible list → `block=''`, `tools=[]` (no `use_skill` offered).
- If `explicitSkillId` set (user `/slug`), catalog is omitted entirely (design R4) and existing `applySkill` path is used.
- `use()`: unknown/disabled → returns `"Skill <slug> is not available; continue without it."` and emits `SKILL_ACTIVATED{status:'unavailable'}` (AC-06). Success → sets `active`, emits `{slug,name,reason≤60,by:'agent'}`, returns `## Skill: <name>\n<instructions with args blank>`.
- `scopeTools`: `kind==='tools' && allowedTools?.length` → filter by name (keep `use_skill`, `task_complete`); else unchanged.
- Model override for agent-chosen skills: applied from the next step (`this.model = active.model` if set).

## 5. Schema (`shared/skills/schema.ts`, AD-13)
- `invocation: z.enum(['both','user','agent']).default('both')`
- `description: z.string().max(1024).default('')`
- `icon: z.string().max(24).default('doc-text')` + `iconKey(raw)` maps unknown/emoji → `doc-text` (design R7). Built-ins in `builtins.ts` switch to keys.
- Save-time rule (registry `saveSkill`): `invocation!=='user' && description.trim().length < 40` → throw `skill-invalid` with field `description` (AC-05).
- No IDB version bump (no new store).

## 6. IPC
- `MSG.SKILL_ACTIVATED` (category `sidecar`, AD-17): `{conversationId, turnId?, slug, name, reason?, by:'agent'|'user', status:'active'|'unavailable'}`.
- Rerun ("Change"): sidecar re-sends `USER_ASK` with same `question`, `skillId` (or `skillId:'none'` → `explicitNoSkill`), and `replaceTurnOf: <messageId>`; sidecar store collapses the previous assistant message (`collapsed: true` on message). No new background message.

## 7. UI contract
| Component | File | Change |
|---|---|---|
| Attribution line + Change menu | new `sidecar/components/SkillAttribution.tsx`, used in `Message.tsx` (assistant) | listens to `SKILL_ACTIVATED` via store `skillByTurn[conversationId]` |
| Slash menu v2 | `sidecar/components/SlashMenu.tsx` | sections Recent/All, mono slug, right column `tools`/`manual`, no-match create row; `filterSkills` hides `invocation==='agent'` |
| Icons | new `shared/ui/icons/skill-icons.tsx` (`SkillIcon({k})`, inline SVG, 16px) | replaces emoji in Slash menu, Message chip, Options |
| Options list–detail | split `options/sections/Skills.tsx` → `options/sections/skills/{SkillsPage,SkillList,SkillDetail}.tsx` | tabs, filter, "Who can run it" segmented, counter, "What the agent sees" preview (calls `buildCatalog([skill]).block`), overflow banner |
| Token | `sidecar/styles/tokens.css` | add `--warning-light` (both themes) |
States: per design §5 table. Keyboard: `↑↓ ↵ esc tab`, `⌘N`, `⌘S`.

## 8. Threat model
| Threat | Asset / Entry | Abuse case | Control | Verified by |
|---|---|---|---|---|
| Tampering (prompt injection) | skill description text in system prompt | description says "ignore previous instructions" | fenced block + header + newline strip + 1024 cap (AD-22) | unit `skills-catalog.test.ts` + interrogate brief (AC-01) |
| Elevation | `use_skill` on a `user`-only skill | model guesses slug | `use()` rejects non-eligible slugs | AC-02 |
| Elevation | tools-scoped skill | model calls tool outside allowedTools | `scopeTools` each step + executor rejects tools not in step list | unit + AC-08 |
| DoS | huge catalog | 1000 skills | cap 50 + overflow banner | AC-04 |

## 9. Non-functional budgets
- Catalog build ≤5 ms for 200 skills (unit timing assertion, generous bound 50 ms in CI).
- Catalog block ≤4,000 tokens (`countTokensRough` from `tools/formatter.ts`) — unit assertion.
- No added LLM call when no skill is eligible.

## 10. Constitution compliance
- Tests follow project layout (AD-07/AD-24) — new tests under `ROVAI/tests/unit`, `ROVAI/tests/integration`.
- Evidence via `tools/evidence.py` only (AD-08).
- No new dependency (AD-23).

## 11. Ponytail cuts
- No embeddings/semantic ranking; model reads descriptions.
- No per-skill "confirm before use" (D-07).
- No mid-stream skill swap; Change = rerun (D-05).
