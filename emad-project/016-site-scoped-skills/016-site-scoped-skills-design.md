# 016 site-scoped-skills — feature design

- Feature ID: 016 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: 014 (catalog ordering R1)
- UI impact: YES — Sidecar suggestions + slash "This site" section; Options › Skills › Details "Where it applies"
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference only.

## 1. Baseline (verified 2026-11-24)
- No URL awareness in skills; `filterSkills()` in `sidecar/components/SlashMenu.tsx` scores by text only and returns the first 8.
- Sidecar header already knows the active tab URL/title.
- Manifest has `host_permissions: <all_urls>`; a per-site block list exists conceptually in Privacy (to confirm in plan).

## 2. Scope
In: `matches`/`excludeMatches` per skill; ranking in slash menu and agent catalog; ≤2 quiet suggestions in a new chat; per-site "Don't suggest"; pattern tester.
Out: auto-running a skill on page load (needs 018-style consent; out); DOM-condition triggers ("when the page has a table").

## 3. User journeys
- UJ-1 Opening the panel on a Jira ticket shows "Triage ticket" and "Link related incidents" above the composer; `⌥1` runs the first.
- UJ-2 Author adds `https://acme.atlassian.net/browse/*`, tests a URL, saves.
- UJ-3 User clicks "Don't suggest on this site" → suggestions hidden for that origin; skills still ranked first in slash.

## 4. Flow
```mermaid
flowchart LR
  TAB[active tab URL] --> M{match skills\ninclude && !exclude}
  M -->|0| N[no suggestions; normal ranking]
  M -->|1..n| R[rank: site → recent → name]
  R --> S[slash menu 'This site' section]
  R --> C[agent catalog order 014-R1]
  R --> G{new chat && origin not muted?}
  G -->|yes| SUG[top 2 suggestions]
```

## 5. UI / UX
1. Suggestions: label "For <host>", max 2 rows (icon, name, short why, `⌥1/⌥2`), "Don't suggest on this site" link. Hidden once the composer has text or the chat has messages.
2. Slash menu: "This site" section with host in mono, then "All skills".
3. Options "Where it applies": segmented Everywhere / Only these sites; table of patterns (mono) with Include/Exclude; Add pattern, Use current site; live "Test a URL" result (dot + reason); three checkboxes for behaviour.

| State | Sidecar | Options |
|---|---|---|
| Loading | Suggestions area reserves 0 height until resolved (no layout jump into chat) | Table skeleton |
| Empty | No matches → nothing rendered | "Everywhere" selected; table hidden |
| Populated | ≤2 suggestions; slash section | Patterns + tester |
| Pending | — | Tester debounced 150 ms, shows "Checking…" |
| Validation | — | Invalid pattern inline error with example |
| Failure | Tab URL unavailable (chrome://, file://) → no suggestions, no error | Save error banner, edits kept |
| Locked | Site on block list → no suggestions; banner only in Options | Banner explaining block list |
| Keyboard | `⌥1/⌥2` run suggestion; Tab reaches them | Table rows `↑↓`, `Del` removes, `⌘↵` add |

## 6. Business rules
- R1 Pattern syntax = Chrome match patterns; `excludeMatches` beats `matches`.
- R2 A skill with patterns and "Hide on other sites" is absent from slash and catalog elsewhere; without it, it only ranks lower.
- R3 Suggestions: new/empty chat only, ≤2, never auto-run, never over the page.
- R4 Muted origins stored per origin, editable in Options › Skills › Muted sites.
- R5 Matching runs in the sidecar/background only; no content script is injected for matching.

## 7. Data
- `SkillSchema`: `matches: string[] (≤20)`, `excludeMatches: string[] (≤20)`, `siteOnly: boolean=false`, `suggest: boolean=true`.
- `chrome.storage.local['skills.mutedOrigins']: string[]`.

## 8. Acceptance criteria
AC-01: Given a skill matching https://acme.atlassian.net/browse/* When the sidecar opens a new chat on PLAT-1182 Then the skill shows as a suggestion and first in the slash menu "This site" section
AC-02: Given an exclude pattern that matches the URL When rendering Then the skill is not suggested even if an include also matches
AC-03: Given siteOnly true When on another site Then the skill is absent from slash and agent catalog
AC-04: Given the user clicks "Don't suggest on this site" When reopening the panel on that origin Then no suggestions show and slash ranking is unchanged
AC-05: Given an invalid pattern When saving Then save is blocked with the inline error
AC-06: Given the composer has text When typing Then suggestions are hidden
