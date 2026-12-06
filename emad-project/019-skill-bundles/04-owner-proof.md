# 019 skill-bundles — Owner Proof

Status: READY

## What you asked for
Support multi-file skill bundles stored in IndexedDB (`skillFiles`), progressive-disclosure `read_skill_file` loading strictly while a bundle skill is active, YAML frontmatter `SKILL.md` sync, and a full Files management tab in Options.

## What changed
- Added IndexedDB v4 store `skillFiles`, validation (`ALLOWED_EXT`, magic-byte image sniff, path traversal rejection, 20-file / 2 MB caps), `brokenRefs()` linting, and cascade delete (`idb.ts`, `files.ts`, `frontmatter.ts`, `registry.ts`).
- Extended `runtime.ts`, `executor.ts`, `ask.ts`, and `AgentActivity.tsx` so `use_skill` lists bundle files and `read_skill_file` is exposed only when an active skill has files, isolating reads strictly by `skillId`.
- Added `SkillFiles.tsx` inside `SkillDetail.tsx` and `SkillsPage.tsx` (`Details` / `Files` subtabs, drop zone, upload table, meter, inline editor, broken-reference warnings) and upgraded `folder.ts` sync for per-skill bundle directories (`SKILL.md` plus files) alongside legacy JSON imports.

## See it yourself
- Sidecar bundle turn citing `references/banned-terms.csv`: `verification/01-ac01-read-file/screenshot.png`
- Options broken-reference warning banner: `verification/04-ac04-broken-ref/screenshot.png`

## The proof
- Typecheck, ESLint (`--max-warnings 178`), and Vite MV3 build exited 0.
- Vitest passed across `skills-files.test.ts` (3), `skills-frontmatter.test.ts` (1), `skills-catalog.test.ts` (8), `skill-files-tab.test.tsx` (1), `skills-sync.test.ts` (1), and `agent-loop-formal.test.ts` (3).
- Playwright Chromium MV3 E2E (`skills-bundle.test.ts` and `skills-agent-picks.test.ts`, 4/4 passed) verified `read_skill_file` rejection when no skill is active, activation via `use_skill`, real CSV retrieval, and Options broken-ref/Files tab rendering.

## How to check it yourself
1. Open Options under Skills, pick or create a custom skill, mention a missing reference path in Instructions to see the warning, then open the Files tab to upload `.md`/`.csv`/`.png` files (disallowed types like `.js` or `.html` are rejected cleanly).
2. Enable folder sync to export/import bundle folders (`SKILL.md` plus attached reference files), or run a prompt in Sidecar targeting the bundled skill.

## Security
- `tools/security_gate.py` passed (exit 0); `.js`/`.html`/invalid images are blocked before IDB writes, traversal sequences (`..`, leading `/`, URL-encoded dot segments) are rejected, HTML/scripts are never executed or injected, and `read_skill_file` is scoped strictly to the active skill ID.

## Not verified / risks
- Folder sync uses real IndexedDB stores with mocked `FileSystemDirectoryHandle` handles in `skills-sync.test.ts` because Chromium headless tests cannot interact with the OS directory picker dialog.
