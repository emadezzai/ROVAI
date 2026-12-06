# 017 skill-launch-surfaces — feature design

- Feature ID: 017 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: 014
- UI impact: YES — context menu, omnibox, inline selection toolbar, NTP, Options › Skills › Details "Launch from"
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference only.

## 1. Baseline (verified 2026-11-24)
- Context menu: two fixed entries in `background/context-menu.ts` (`cc-ask-selection`, `cc-ask-page`).
- Omnibox: keyword `rovai` in `manifest.json`; `background/sw.ts:240` forwards text as `QUICK_ASK`; no suggestions.
- Inline popover: `src/inline/` with fixed actions; not skill-driven.
- Commands: `open-sidecar`, `ask-quick` in `manifest.json`. Chrome allows max 4 commands with suggested keys; extra commands must be declared statically and bound by the user.

## 2. Scope
In: per-skill surface toggles; context submenu by context type; omnibox `/` completion via `onInputChanged`; inline toolbar ≤4 skills + More; NTP pinned row; 3 global shortcut slots (`skill-slot-1..3` commands); in-panel per-skill shortcuts.
Out: page-injected floating buttons; mobile.

## 3. User journeys
- UJ-1 Select text → toolbar "Explain" → side panel opens with selection quoted, skill attributed, answer streams.
- UJ-2 Right-click a link → ROVAI › "Summarize link" → panel opens on current tab and reads the link target.
- UJ-3 Type `rovai /tr` in the address bar → pick /translate → runs on the current tab.
- UJ-4 Bind "Morning brief" to Slot 1 → press keys anywhere → brief runs.

## 4. Flow
```mermaid
flowchart LR
  CM[context menu click] --> L
  OB[omnibox enter] --> L
  IN[inline toolbar] --> L
  NTP[NTP pinned] --> L
  KEY[command skill-slot-n] --> L
  L[launchSkill(skillId, ctx: selection/link/image/page, tabId)] --> SP[open side panel for tab]
  SP --> ASK[CHAT_ASK skillId + ctx]
```

## 5. UI / UX
1. Context menu: parent "ROVAI" → "Ask about selection…" → skills for this context type → "Manage skills…". Rebuilt when skills change (debounced 500 ms).
2. Selection toolbar: dark pill, text labels only, ≤4 + More (More opens the slash menu in panel).
3. Omnibox: keyword chip; rows `/slug — description`; last row "Ask ROVAI: <text>".
4. NTP: "Pinned" + up to 6 small buttons with line icons + Edit.
5. Options "Launch from": row per surface with toggle; right-click has context segmented; toolbar shows "n of 4 used"; shortcut slot picker shows current Chrome keys.

| State | Surfaces | Options |
|---|---|---|
| Loading | Context menu built at SW start from cache; never empty while loading | Toggles disabled until skill loaded |
| Empty | No opted-in skills → only "Ask about selection…" | NTP row hidden when nothing pinned |
| Populated | As mockup | As mockup |
| Pending | Panel opens immediately; attribution "Starting <skill>" | Toggle flips optimistically, reverts on error |
| Validation | — | Toolbar full (5th) → warning; slot taken → choose to move |
| Failure | Restricted page (chrome://, Web Store) → notification "Can't run here" | Save error banner |
| Locked | Slot without keys (Chrome conflict) | Banner with path to chrome://extensions/shortcuts |
| Keyboard | Toolbar: `⌥⇧1..4` while selection exists; omnibox arrows | All toggles reachable, Space toggles |

## 6. Business rules
- R1 Every surface calls one `launchSkill()`; no surface builds prompts itself.
- R2 Context type decides input: selection → quoted text; link → URL fetched via `get-url-content`; image → image URL to vision slot; page → tab.
- R3 Toolbar cap 4, NTP cap 6, slots 3. Order = user order in Options.
- R4 Skills with invocation `agent` (014) cannot be bound to surfaces.
- R5 Workflow skills (015) launched from a surface still stop at approval gates.

## 7. Data
- `SkillSchema`: `surfaces: { contextMenu: ('selection'|'link'|'image'|'page')[], inline: boolean, omnibox: boolean, ntp: boolean, slot?: 1|2|3 }`, defaults: omnibox true, rest off; built-ins Explain/Translate/Summarize default to inline + context selection.
- `chrome.storage.local['skills.surfaceOrder']: {inline: string[], ntp: string[]}`.
- Manifest: add commands `skill-slot-1..3` without suggested keys.

## 8. Acceptance criteria
AC-01: Given Explain enabled for right-click selection When the user right-clicks selected text Then ROVAI › Explain exists and running it opens the panel with the selection quoted and Explain attributed
AC-02: Given typing "rovai /tr" in the address bar Then suggestions list /translate and /triage and Enter on /translate runs it on the active tab
AC-03: Given 4 skills in the selection toolbar When enabling a 5th Then the warning shows and it is not added
AC-04: Given Morning brief on Slot 1 with keys set When pressing the keys on a normal page Then the skill runs in that tab's panel
AC-05: Given a chrome:// tab When any surface launches a skill Then a "Can't run here" notification shows and nothing else happens
AC-06: Given a skill change When saved Then the context menu reflects it within 1 s
