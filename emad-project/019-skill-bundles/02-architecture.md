# 019 skill-bundles — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25. Depends on 014 DONE (`use_skill`, `SkillRuntime.active`). Reverse required: NO.

## 1. Current → target
- Skills live in IDB store `skills` (`shared/storage/idb.ts`, `DB_VERSION=3`, additive upgrade loop with `keyPath:'id'`).
- Folder sync writes `skills/<id>.json` (`shared/sync/folder.ts` ~L268–301) with tombstones.
- Target: store `skillFiles`; SKILL.md is generated/parsed from the skill record (frontmatter ↔ fields); `read_skill_file` tool exposed only while a skill is active.

```mermaid
flowchart LR
  UI[Options Files tab] -->|put/delete| SF[(IDB skillFiles\nid=skillId:path)]
  UI -->|save| SK[(IDB skills\nfiles index)]
  RT[runtime.use] -->|returns body + file index| M[model]
  M -->|read_skill_file path| RF[runtime.readFile]
  RF --> SF
  SYNC[folder.ts] <--> |skills/<slug>/SKILL.md + files| FS[(sync folder)]
```

## 2. Caller usage sketch
```ts
await putSkillFile(skillId, 'references/banned-terms.csv', file);   // validates type/size/limits
const md = toSkillMd(skill);  const parsed = fromSkillMd(text);      // frontmatter round trip
// model side, only while active:
read_skill_file({ path: 'references/banned-terms.csv' }) // → text (≤200 KB) or image block
```

## 3. Candidates
| | A: separate `skillFiles` store, lazy read tool | B: inline files into `instructions` at use time |
|---|---|---|
| Context cost | only files the model asks for | every file every use |
| Big files | fine (2 MB cap) | blows context |
Winner: **A** (progressive disclosure, D-03).

## 4. Contracts
- `ROVAI/src/shared/skills/files.ts` (new): `ALLOWED_EXT`, `putSkillFile`, `getSkillFile`, `listSkillFiles`, `deleteSkillFile`, `renameSkillFile`; errors `skill-invalid` with reason `type|size|count|path`. Path rules: relative, no `..`, no leading `/`, `[a-z0-9._/-]`, ≤120 chars.
- `ROVAI/src/shared/skills/frontmatter.ts` (new): `toSkillMd(skill)`, `fromSkillMd(text) → {name, description, invocation, body}`; flat `key: value` + folded multi-line values; unit-tested (AD-23, no yaml dep).
- `ROVAI/src/background/skills/runtime.ts` (014) additions: `use()` appends `Files:` index (path · size) to the tool_result; new tool `read_skill_file{path}` added to step tools only when `active?.files?.length` (via `scopeTools`); handler reads `getSkillFile(active.id, path)`; text >200 KB → truncated + notice; images → image block (existing `toImageBlock` pattern); miss → `"File not found: <path>"` (run continues).
- Lint: `brokenRefs(skill)` = relative paths mentioned in instructions not in files → warnings list for UI (AC-04).

## 5. Data & migration (AD-18)
- `STORES.skillFiles = 'skillFiles'`, `DB_VERSION 3 → 4`; upgrade adds index `skillId`. Record `{id: \`${skillId}:${path}\`, skillId, path, mime, size, content: string|Blob, updatedAt}`.
- `Skill.files: {path,size,mime}[]` default `[]` (AC-13 compatible).
- Expand-only; rollback = older build ignores the extra store (IDB keeps it). Delete skill → delete its files in same transaction helper (`deleteSkill` updated).
- Quota error (`QuotaExceededError`) → `skill-invalid` reason `storage` surfaced as banner with retry.
- Folder sync: write `skills/<slug>/SKILL.md` + files; read both new folders and legacy `<id>.json`; tombstone semantics unchanged.

## 6. UI contract
New `options/sections/skills/SkillFiles.tsx` (tab "Files"): tree, editor (`<textarea>` with mono + line numbers; no editor dependency), image preview, drop zone, upload result table, storage meter, broken-ref banner, built-in read-only "Duplicate to edit". Sidecar: activity rows already render tool calls (`AgentActivity.tsx`); add label mapping `read_skill_file` → path in mono.

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Tampering | upload | `.js`/`.html` payload | extension allowlist + MIME sniff for images; never executed or rendered as HTML | AC-03 |
| Path traversal | `read_skill_file` | `../../` to other skill | path regex + key scoped to active skillId | AC-05 |
| DoS | upload | 1 GB file | 2 MB/skill, 20 files | AC-03 |
| Info disclosure | other skill's files | model asks for another skill's path | lookup always `active.id:path` | AC-02 |

## 8. Budgets
`read_skill_file` ≤50 ms for 200 KB; Files tab opens ≤300 ms with 20 files.

## 9. Constitution compliance
No scripts (D-02, MV3); no dependency; tests in project layout.

## 10. Ponytail cuts
No PDF (D-05); no code editor library; no nested folders deeper than one level in UI (paths allow it).
