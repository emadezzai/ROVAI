# 017 skill-launch-surfaces — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25. Depends on 014 DONE. Reverse required: NO.

## 1. Current → target
Verified 2026-11-24:
- Context menu: `background/context-menu.ts` builds 2 fixed entries (`contextMenuDefs()`), click → `openSidePanelForTab` + broadcast prompt.
- Omnibox: `background/sw.ts:240` `onInputEntered` → `QUICK_ASK` to sidecar; no `onInputChanged` suggestions.
- Commands: `sw.ts:95` `chrome.commands.onCommand`; manifest declares `open-sidecar`, `ask-quick`.
- Inline popover: `src/inline/actions.ts` (`INLINE_ACTIONS`, `siteActions`), `inline/inline.ts` sends prompts via `chrome.runtime.sendMessage`.
- NTP: `src/ntp/components/SearchBox.tsx`.

Target: every surface resolves to one call `launchSkill()` in the background, which opens the panel and hands the sidecar a `QUICK_ASK` with `skillId` + context.

```mermaid
flowchart LR
  CM[context-menu.ts] --> L
  OB[sw.ts omnibox] --> L
  CMD[sw.ts commands skill-slot-n] --> L
  IN[inline/inline.ts → MSG.SKILL_LAUNCH] --> L
  NTP[ntp SearchBox pinned → MSG.SKILL_LAUNCH] --> L
  L[background/skills/launch.ts launchSkill] --> SP[openSidePanelForTab]
  L --> Q[broadcast QUICK_ASK {prompt, skillId, context}]
  Q --> US[sidecar useSend → USER_ASK skillId]
```

## 2. Caller usage sketch
```ts
await launchSkill({ skillId, tabId: tab.id, ctx: { kind: 'selection', text: info.selectionText } });
await launchSkill({ skillId, tabId, ctx: { kind: 'link', url: info.linkUrl } });
const menus = surfaceMenus(await listSkills());   // → ContextMenuDef[]
```

## 3. Candidates
| | A: single `launchSkill` + existing `QUICK_ASK` | B: each surface sends `USER_ASK` directly |
|---|---|---|
| Panel open + attribution consistent | yes | duplicated per surface |
| Restricted-page handling | one place | 5 places |
Winner: **A** (AD-14).

## 4. Contracts
- `ROVAI/src/background/skills/launch.ts` (new):
  ```ts
  export type LaunchCtx = { kind: 'selection'; text: string } | { kind: 'link'; url: string } | { kind: 'image'; url: string } | { kind: 'page' };
  export async function launchSkill(i: { skillId: string; tabId?: number; ctx: LaunchCtx }): Promise<{ ok: true } | { ok: false; code: 'restricted-page' | 'skill-not-found' | 'skill-disabled' }>;
  ```
  Restricted URLs (`chrome://`, `chrome-extension://`, Web Store, `about:`) → `notify` "Can't run here" (existing `background/notify.ts`) and return `restricted-page`. Link ctx: prompt prefix includes URL; agent uses `browser_get_url_content`. Image ctx: image attached via existing `images:[{url}]` payload.
- `surfaceMenus(skills)` in `background/context-menu.ts`: parent `rovai` → `Ask about selection…` (existing) → skills with `surfaces.contextMenu` containing the context → separator → `Manage skills…`. Rebuild on `SKILLS_CHANGED` (debounced 500 ms). Menu ids `skill:<skillId>:<ctx>`.
- Omnibox: `chrome.omnibox.onInputChanged` → if text starts with `/`, suggest up to 5 `filterSkills` results with `surfaces.omnibox` (XML-escaped description); enter `/slug rest` → `launchSkill({ctx:{kind:'page'}})` with rest as question.
- Commands: manifest adds `skill-slot-1..3` (no `suggested_key`); `onCommand('skill-slot-n')` → skill with `surfaces.slot===n`. `chrome.commands.getAll()` read in Options to show keys / "no keys" state.
- `MSG.SKILL_LAUNCH {skillId, ctx}` (from inline/NTP, sender trust per 007), `MSG.SKILLS_CHANGED` (broadcast after `saveSkill`/`deleteSkill`) — AD-17.

## 5. Schema (AD-13)
`surfaces: z.object({ contextMenu: z.array(z.enum(['selection','link','image','page'])).default([]), inline: z.boolean().default(false), omnibox: z.boolean().default(true), ntp: z.boolean().default(false), slot: z.union([z.literal(1),z.literal(2),z.literal(3)]).optional() }).default({})`.
Order lists: `chrome.storage.local['skills.surfaceOrder'] = { inline: string[], ntp: string[] }`. Caps (AD-25): inline 4, NTP 6, slots unique. Built-ins Explain/Translate/Summarize default `inline:true, contextMenu:['selection']` (D-04). `invocation==='agent'` skills cannot enable surfaces (saveSkill rejects).

## 6. UI contract
| Surface | File | Change |
|---|---|---|
| Inline toolbar | `inline/actions.ts`, `inline/inline.ts`, `inline/popover.ts` | actions = 4 skills from order list + More (opens panel slash menu); text labels; `⌥⇧1..4` |
| NTP pinned row | `ntp/components/SearchBox.tsx` (+ new `ntp/components/PinnedSkills.tsx`) | hidden if none pinned or NTP override off (D-05) |
| Options "Launch from" | new `options/sections/skills/SkillSurfaces.tsx` | toggles, context segmented, cap warnings, slot picker, Chrome keys display + locked state |

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Spoofing | `SKILL_LAUNCH` from content scripts (inline) | page script forges launch | existing 007 sender trust (`sender.id === runtime.id`, content-script origin check) | AC-01 interrogate note in unit test |
| Info disclosure | link ctx | launching on attacker URL leaks page | agent fetches link only on user click; no auto fetch | AC-01 |
| Omnibox XSS | suggestion description | `<` in description breaks XML | escape | unit |

## 8. Budgets
Context menu rebuild ≤1 s after save (AC-06). Omnibox suggestions ≤50 ms.

## 9. Constitution compliance
Native surfaces stay native (UI-01); tests in project layout; no dependency.

## 10. Ponytail cuts
No floating page buttons; no per-skill custom global keys beyond 3 slots (D-02).
