# 014 agent-skill-discovery — feature design

- Feature ID: 014 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: — (foundation for 015–023)
- UI impact: YES — Sidecar (attribution line, override menu, slash menu v2), Options › Skills (list–detail)
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (kit: `../skills-design-kit/kit.css`, visual rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference only (Comet shortcuts, Agent Skills progressive disclosure); no artifact probed.

## 1. Baseline (verified 2026-11-24)
- Skill = slash command only. Applied in one place: `ROVAI/src/background/handlers/chat/ask.ts:244` via `applySkill()` (`shared/skills/registry.ts`).
- Agent loop (`background/agent/loop.ts`) never reads skills. The model cannot choose a skill.
- `description` max 200 chars (`shared/skills/schema.ts`); used only for slash-menu filtering.
- Icons are emoji (`icon: z.string().max(8)`, built-ins `📄`, `✨`…), rendered in `SlashMenu.tsx`.
- Options › Skills is a flat list + modal editor (`options/sections/Skills.tsx`).

## 2. Scope
In: skill catalog in chat + agent system prompt; `use_skill` tool; invocation policy per skill; attribution + override UI; slash menu v2; list–detail settings; emoji → line-icon set.
Out: multi-step workflows (015), site matching (016), bundled files (019), run history (023).

## 3. User journeys
- UJ-1: User on a PR page types "turn this into release notes". Agent calls `use_skill('release-notes')`, panel shows "Using skill Release notes · Change", answer follows.
- UJ-2: Wrong skill chosen. User clicks Change → picks another or "No skill" → same message reruns; first answer collapses in history.
- UJ-3: User marks a personal skill "Only you" → agent never sees it; `/slug` still works.

## 4. Flow
```mermaid
sequenceDiagram
  participant U as User
  participant S as Sidecar
  participant B as Background (chat/agent)
  participant M as Model
  U->>S: plain message
  S->>B: CHAT_ASK (no skillId)
  B->>B: buildCatalog(skills, url) ≤ 50 entries
  B->>M: system + catalog + tool use_skill
  M->>B: use_skill{slug, reason}
  B->>S: SKILL_ATTRIBUTION{slug, reason}
  B->>B: applySkill(full instructions, tools, model)
  B->>M: continue turn
  M-->>S: stream answer
```

## 5. UI / UX
Screens (all in mockup):
1. Attribution line above answer: slash glyph · "Using skill **Name**" · "Change". Renders before first token. No badge, no accent colour.
2. Override menu: chosen skill (checked, with reason), other matches, "No skill". `↑↓ ↵ esc`.
3. Slash menu v2: sections Recent / All skills (count), mono slug + name + one-line description, right column `tools` or `manual`. Footer shows keys and "Manage skills". No-match state offers "Create skill /x" and "send as text".
4. Options › Skills: tabs All/Built-in/Custom/Disabled with counts; filter; list (icon, name, origin · who-runs, last used); detail with "Who can run it" segmented control, "When to use it" (counter /1024), Instructions, "What the agent sees" preview.

| State | Sidecar | Options › Skills |
|---|---|---|
| Loading | Attribution line appears only after `use_skill` resolves; activity row "Loading skill" | 3 skeleton rows, fixed height |
| Empty | Slash no-match panel with create action | Custom tab: "No custom skills yet" + New skill / Import |
| Populated | Attribution + activity + answer | List–detail, first item selected |
| Pending | Override rerun: menu closes, previous answer collapses, activity restarts | "Saving…" text in detail header; inputs stay editable |
| Validation | — | "When to use it" < 40 chars with "You and the agent" → inline error + fix hint |
| Failure | Skill deleted/disabled mid-turn → warning banner, default assistant answers | Save failure → inline banner with Retry, edits kept |
| Locked | Skill whose tools are disabled → not offered to agent; slash shows "tools off" | Read-only built-in fields show "Duplicate to edit" |
| Keyboard | `/` opens menu, `↑↓ ↵ tab esc`; Change menu reachable by Tab | List `↑↓`, `⌘N` new, `⌘S` save; visible focus ring |

Copy rules: sentence case, verbs on buttons, no "AI"/"magic"/"smart", no emoji.

## 6. Business rules
- R1 Catalog: one line per eligible skill `- <slug>: <description>`, max 50 entries and ~4k tokens. Order: site-matched (016) → used in last 7 days → name. Overflow reported in Options (banner), never silently.
- R2 Eligible = `enabled && invocation ∈ {both, agent}`; for `kind:'tools'` all `allowedTools` currently enabled.
- R3 Progressive disclosure: full `instructions` enter context only after `use_skill`. At most 1 active skill per turn; a second `use_skill` replaces the first and is shown as a new attribution line.
- R4 Explicit `/slug` from the user always wins; the agent cannot switch away from a user-chosen skill.
- R5 Same mechanism in chat (`ask.ts`) and agent loop (`loop.ts`), one shared `resolveSkillTurn()`.
- R6 `invocation: 'agent'` skills are hidden from the slash menu but listed in Options.
- R7 Icons: `icon` becomes a key from a fixed set (`doc-text, search, table, globe, steps, file, …`); stored emoji map to `doc-text` on read. No migration write needed.

## 7. Data
- `SkillSchema`: add `invocation: enum('both','user','agent').default('both')`; `description.max(1024)`; `icon` = icon key (string, validated against set, fallback `doc-text`).
- Event `SKILL_ATTRIBUTION {turnId, slug, reason, by:'agent'|'user'}` on the existing sidecar broadcast channel.
- Invariant: stored skills without `invocation` parse as `both`; existing exports still import.

## 8. Acceptance criteria
AC-01: Given an enabled skill "release-notes" with invocation both When the user sends "write release notes for this PR" without a slash Then the model receives the catalog line, calls use_skill, and the sidecar shows "Using skill Release notes" before the first answer token
AC-02: Given a skill with invocation user When any chat or agent turn is built Then its slug is absent from the catalog and still runs via /slug
AC-03: Given an agent-chosen skill When the user picks "No skill" from Change Then the same message reruns without skill instructions and the first answer stays in history collapsed
AC-04: Given 64 eligible skills When a turn is built Then exactly 50 are listed in the documented order and Options shows the overflow banner
AC-05: Given a description under 40 chars and invocation both When the user saves Then save is blocked with the inline error and focus moves to the field
AC-06: Given a skill deleted during a running turn When use_skill resolves Then the warning banner shows and the turn completes with the default assistant
AC-07: Given stored skills with emoji icons When the Skills page and slash menu render Then line icons render and no emoji appears
AC-08: Given the agent loop (not chat) When a matching task starts Then the same catalog/use_skill path runs and attribution appears in the task panel
