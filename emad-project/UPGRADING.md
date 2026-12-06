# Upgrading an installed Emad project

The installer is intentionally non-destructive for project-owned files, but it does replace kit-owned directories.

## Recommended upgrade

1. Commit or stash project work first.
2. Pin a reviewed kit commit when reproducibility matters:

   ```bash
   EMAD_KIT_REF=<full-40-char-sha> ./install.sh
   # or
   ./install.sh --ref=<full-40-char-sha>
   ```

   `EMAD_KIT_REPO` / `--repo` may point at a local checkout or mirror for testing and air-gapped upgrades.

3. Run the installer from the project root. It stages `.agents/skills`, `tools`, `vendor`, and `emad-project`, backs up the previous copies under a temporary `.emad-install.*` directory, swaps them in, and restores the backup if installation fails.

## What is preserved

- An existing `emad-project/INDEX.md` is kept.
- Project feature folders and memory files under `emad-project/` are kept unless they collide with kit-owned files copied by the installer.
- Existing `AGENTS.md` / `CLAUDE.md` content is preserved; the Emad workflow block is updated in place.
- Foreign real directories under `.claude/skills` are not overwritten.

## Migration notes

- After upgrading, run `python3 tools/emad.py status` and `python3 tools/agents_setup.py check`.
- If `INDEX.md` was customized, diff it against the kit template before accepting upstream changes.
- For concurrent feature worktrees, do not merge shared `INDEX.md`/`CODEBASE-MAP.md` edits from multiple branches blindly; apply them in the integration pass after feature branches merge.
- The installed kit version is recorded in `emad-project/KIT-VERSION`; this guide is installed as `emad-project/UPGRADING.md`. Compare the installed version with the source `VERSION`/`CHANGELOG.md` before assuming migration steps are complete.
