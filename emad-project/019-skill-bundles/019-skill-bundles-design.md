# 019 skill-bundles — feature design

- Feature ID: 019 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: 014 (use_skill, progressive disclosure)
- UI impact: YES — Options › Skills › Files tab, Sidecar activity rows
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference (Agent Skills SKILL.md layout).

## 1. Baseline (verified 2026-11-24)
- Skill is one record in IndexedDB store `skills` (`shared/storage/idb.ts`); `instructions` is one string; no attachments.
- Folder sync writes one JSON per skill (`shared/sync/folder.ts`, dir `skills/`).
- MV3 forbids remote/eval code; skills cannot ship executable scripts.

## 2. Scope
In: per-skill files (text + images) with SKILL.md (frontmatter + body) as the canonical body; tool `read_skill_file(path)` available only while the skill is active; Files tab editor; limits; broken-reference lint; folder sync of bundles as real folders.
Out: executable scripts; files over 2 MB per skill; binary formats other than images.

## 3. User journeys
- UJ-1 Author adds `voice-and-tone.md` and `banned-terms.csv`, references them in SKILL.md, saves.
- UJ-2 Run: agent reads only the files the steps need; activity shows each path.
- UJ-3 Author uploads `lint.js` → rejected with reason.

## 4. Flow
```mermaid
sequenceDiagram
  participant M as Model
  participant B as Background
  participant DB as IndexedDB skillFiles
  M->>B: use_skill(brand-copy-review)
  B->>M: SKILL.md body + file index (paths, sizes)
  M->>B: read_skill_file(references/banned-terms.csv)
  B->>DB: get(skillId, path)
  DB-->>B: content (≤200 KB text / image block)
  B-->>M: tool_result
```

## 5. UI / UX
1. Files tab: tree (SKILL.md pinned, folders `references/`, `templates/`), sizes in mono, storage meter at bottom; code editor right with line numbers, Markdown/CSV/JSON highlighting; images show a preview.
2. Add files: picker + drop zone over the tree; result summary table for partial success.
3. Run-time: activity row per file read, path in mono.

| State | Files tab | Sidecar |
|---|---|---|
| Loading | Tree skeleton; editor blank with fixed size | — |
| Empty | Only SKILL.md; hint "Add references the instructions can point to" | — |
| Populated | Tree + editor | Read rows |
| Pending | Upload rows show progress; Save disabled during upload | Read row spinner |
| Validation | Disallowed type, size, path clash, frontmatter missing `name`/`description` | — |
| Failure | Broken reference lint banner; storage quota error with retry | `read_skill_file` miss → row "File not found", run continues |
| Locked | Built-in skills: files read-only, "Duplicate to edit" | — |
| Keyboard | Tree `↑↓ ← →`, `F2` rename, `Del` delete, `⌘S` save | — |

## 6. Business rules
- R1 Allowed types: `.md .txt .csv .json .yaml .yml .png .jpg .jpeg .svg`. No scripts.
- R2 Limits: 20 files, 2 MB per skill, 200 KB per text file read (truncated with notice).
- R3 `read_skill_file` exists only during a turn where the skill is active; paths are bundle-relative; `..` rejected.
- R4 SKILL.md frontmatter `name`/`description`/`invocation` are the source of truth and stay in sync with the Details tab fields.
- R5 Lint on save: every relative path mentioned in SKILL.md must exist (warning, not block).

## 7. Data
- New IDB store `skillFiles` keyed `[skillId, path]`: `{skillId, path, mime, size, content: string | Blob, updatedAt}`.
- `Skill.files: {path, size, mime}[]` index for fast listing.
- Folder sync: `skills/<slug>/SKILL.md` + files; legacy `<id>.json` still imported.

## 8. Acceptance criteria
AC-01: Given a skill with references/banned-terms.csv When the agent runs it and calls read_skill_file Then the content is returned and the sidecar shows the path as an activity row
AC-02: Given a skill not active in the turn When the model calls read_skill_file Then the tool is not available
AC-03: Given an upload of lint.js and a 3.4 MB PDF When adding files Then both are rejected with reasons and valid files are added
AC-04: Given SKILL.md referencing a missing path When saving Then the warning banner names the path and save succeeds
AC-05: Given a path containing ".." When read_skill_file is called Then it fails with "invalid path"
AC-06: Given folder sync enabled When a bundle is saved Then skills/<slug>/ contains SKILL.md and all files
