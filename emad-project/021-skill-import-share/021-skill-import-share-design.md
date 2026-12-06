# 021 skill-import-share — feature design

- Feature ID: 021 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: 014 (invocation), 019 (SKILL.md bundle format)
- UI impact: YES — Options › Skills: Import dialog, Review dialog, share menu, update diff
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference (Agent Skills SKILL.md format).

## 1. Baseline (verified 2026-11-24)
- Options › Skills has "Export all" (JSON) and an import label that reads JSON (`options/sections/Skills.tsx` ~L175–190); `importSkill()` in `shared/skills/registry.ts` validates with Zod and writes directly — no review step.
- Folder sync (`shared/sync/folder.ts`) imports any skill JSON in the sync dir silently.

## 2. Scope
In: import from folder/.zip/SKILL.md/URL (GitHub tree, raw, zip)/paste; capability review; collision handling; export .zip / copy SKILL.md / save to team folder; source tracking and update check with diff; capability-diff warning; legacy JSON import kept.
Out: public skill marketplace; hosted share links; signing.

## 3. User journeys
- UJ-1 Paste GitHub folder URL → Fetch → Review lists capabilities → Install.
- UJ-2 Name clash → Import as copy or Replace.
- UJ-3 Update check finds new commit → diff → warning about new capability → Apply.
- UJ-4 Copy SKILL.md → paste into team chat.

## 4. Flow
```mermaid
flowchart LR
  SRC[file / zip / URL / paste] --> P[parse SKILL.md + files]
  P -->|invalid| E[error banner]
  P --> C[derive capabilities: tools, site patterns, MCP, schedules, steps]
  C --> RV[Review dialog]
  RV -->|Install| S[(save: enabled, invocation=user until first manual run)]
  S --> U{source is URL?}
  U -->|yes| UC[update check on open of Skills page, max 1/day]
  UC --> D[diff + capability delta] --> RV
```

## 5. UI / UX
1. Import dialog: drop zone, "or from a link" URL + Fetch, Review button disabled until parsed.
2. Review dialog: name, description, key-value (source + commit, files, runs), "This skill will be able to" list — each item a consequence sentence; risky items (act on pages, send data out) use warning-tinted icon; link to view files; footer note on first-run gating.
3. Share menu: Export as .zip, Copy SKILL.md, Save to team folder (when folder sync is set).
4. Update card: commit range, diff of SKILL.md, capability delta banner.

| State | Import | Review | Update |
|---|---|---|---|
| Loading | Fetch button spinner; dialog stays | Capabilities list skeleton | "Checking for updates…" text in list header |
| Empty | Drop zone + URL | — | No card |
| Populated | Parsed summary | Capability list | Diff card |
| Pending | Install spinner on button; Cancel still works | — | Apply spinner |
| Validation | No SKILL.md, bad frontmatter, disallowed files (019 R1), size | Name clash choice | — |
| Failure | Fetch 404/CORS/network → retry; zip corrupt | — | Fetch failure silent in list, visible in detail |
| Locked | Org policy disables imports (managed storage) | — | — |
| Keyboard | Drop zone focusable, `↵` opens picker; `esc` closes | `↵` Install when focused | `↵` Apply |

## 6. Business rules
- R1 Nothing imported runs before the Review dialog is accepted; folder-sync imports of unknown skills go to a "Pending review" list.
- R2 Imported skills start with `invocation: 'user'`; after the first manual run the original declared invocation applies.
- R3 Capability derivation is deterministic from schema fields (allowedTools, steps, matches, mcp requirements) and lists everything; text heuristics only add, never remove.
- R4 Updates that add a capability require re-review; text-only updates show diff and apply on click.
- R5 URL fetch only over https; GitHub tree URLs are resolved through the public API; no credentials sent.
- R6 Managed policy key `skills.importDisabled` (chrome.storage.managed) locks import.

## 7. Data
- `Skill.source?: {kind:'url'|'file'|'paste', url?, commit?, importedAt, lastCheckedAt}`; `Skill.reviewedCapabilities: string[]`.
- `pendingReview` IDB list for folder-sync arrivals.

## 8. Acceptance criteria
AC-01: Given a GitHub folder URL with SKILL.md and 4 files When Fetch then Install Then the skill and files are saved and listed with source and commit
AC-02: Given an imported skill When reviewing Then every tool, site pattern and MCP requirement it declares appears as a capability sentence
AC-03: Given a newly installed skill When the agent builds its catalog Then the skill is absent until the user runs it once manually
AC-04: Given an update that adds an MCP requirement When applying Then the review dialog is shown again before saving
AC-05: Given a name collision When importing Then the user must choose copy or replace
AC-06: Given a skill JSON dropped in the sync folder by another device When syncing Then it lands in Pending review and does not run
AC-07: Given managed policy importDisabled When opening Import Then the locked banner shows and no source is accepted
