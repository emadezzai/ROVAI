# 016 site-scoped-skills — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25. Depends on 014 DONE (`runtime.buildCatalog` rank hook). Reverse required: NO.

## 1. Current → target
- `filterSkills()` (`sidecar/components/SlashMenu.tsx`) is text-only; `buildCatalog` (014) orders recent → name.
- Sidecar knows the active tab URL (header context); `ask.ts` knows `pageUrl`.
- Target: one pure matcher shared by sidecar (slash + suggestions) and background (catalog rank). No content script.

```mermaid
flowchart LR
  URL[active tab URL] --> MS[shared/skills/match.ts\nmatchesUrl(skill,url)]
  MS --> SL[SlashMenu 'This site' section]
  MS --> SG[SkillSuggestions ≤2]
  MS --> CAT[runtime.buildCatalog rank]
  MUTE[(storage.local skills.mutedOrigins)] --> SG
```

## 2. Caller usage sketch
```ts
import { siteSkills, compilePattern } from '../../shared/skills/match';
const { here, others } = siteSkills(skills, tab.url);           // sidecar
const ranked = buildCatalog(skills, { url: pageUrl, rank: siteRank }); // background (014 hook)
compilePattern('acme.atlassian.net/browse') // → { ok:false, error:'Add a scheme and path, e.g. https://…/*' }
```

## 3. Candidates
| | A: own match-pattern compiler (Chrome spec) | B: `chrome.declarativeContent` / content-script injection |
|---|---|---|
| Works in sidecar + SW + tests | yes (pure) | SW only, needs rules API |
| Shows match reason in tester | yes | no |
| Red flags | ~60 lines to maintain | platform coupling, untestable in vitest |
Winner: **A** (D-02). Pure function, highest test seam = unit tests on spec examples.

## 4. Module contract — `ROVAI/src/shared/skills/match.ts` (new)
```ts
export function compilePattern(p: string): { ok: true; re: RegExp } | { ok: false; error: string };
export function matchesUrl(s: Pick<Skill,'matches'|'excludeMatches'>, url: string): { match: boolean; by?: string; excludedBy?: string };
export function siteSkills(skills: Skill[], url?: string): { here: Skill[]; others: Skill[] };  // here = matches && enabled; others drop siteOnly skills
export function siteRank(s: Skill, url?: string): number; // 1 match, 0 otherwise
```
- Spec: `<scheme>://<host><path>`; scheme `*|http|https`; host `*`, `*.x`, exact; path glob `*`. `<all_urls>` allowed. Exclude wins (R1). Non-http(s) URL → no matches (failure state).

## 5. Schema (AD-13)
`matches: z.array(z.string()).max(20).default([])`, `excludeMatches` same, `siteOnly: z.boolean().default(false)`, `suggest: z.boolean().default(true)`. `saveSkill` rejects invalid patterns (`skill-invalid`, field `matches[i]`).
Storage: `chrome.storage.local['skills.mutedOrigins']: string[]` via `shared/skills/muted.ts` (`isMuted(origin)`, `mute`, `unmute`).

## 6. UI contract
| Component | File | Behaviour |
|---|---|---|
| Suggestions | new `sidecar/components/SkillSuggestions.tsx` in empty-chat state above composer | ≤2 rows, `⌥1/⌥2`, hidden when composer non-empty or chat has messages, "Don't suggest on this site" → `mute(origin)` |
| Slash section | `SlashMenu.tsx` | "This site · <host>" section first |
| Where it applies | new `options/sections/skills/SkillSites.tsx` in Details tab | segmented Everywhere/Only these sites, pattern table, Use current site (`chrome.tabs.query` last focused normal window), live tester (150 ms debounce), 3 checkboxes, Muted sites list |
States per design §5.

## 7. Threat model
Low risk surface; no new permissions. Muted origins are origin strings only (no paths/history stored).

## 8. Budgets
- `siteSkills` for 200 skills ≤5 ms (unit bound 50 ms). Suggestions render with no layout shift (area height 0 until resolved).

## 9. Constitution compliance
Tests in project layout; evidence via `tools/evidence.py`; no dependency.

## 10. Ponytail cuts
No DOM triggers (D-05), no auto-run (D-03), no regex patterns for users.
