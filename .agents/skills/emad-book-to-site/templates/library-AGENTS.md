# Library: learning project

This folder is a standalone learning project: every book, article, documentation site, video and course the
user wants to learn is re-taught here as an interactive Egyptian Arabic site, and all of them are served
together on one port.

## Layout

- `index.html` - library home: folders (drag and drop), one cover per item, search, tag filter, reading progress (generated, do not edit)
- `NNN-<name>/` - one item each (`001-...`, `002-...`): `index.html`, `pages/`, `assets/`, `media/` (audio/video), `manifest.json`.
  Items are self-contained: delete the original source after extraction if you like. `*/media/` is git-ignored.
- `shared/` - the only copy of the theme and scripts all items use (locked, generated)
- `docker-compose.yml`, `docker/nginx.conf` - serve the library on http://localhost:10001 (generated)
- `.agents/skills/emad-book-to-site/`, `.claude/skills/emad-book-to-site/` - the skill that builds items
- `../.book-work/NNN-<name>/` - extraction output and authored content JSON per item (outside the site)

## Working here

- To add an item, use the `emad-book-to-site` skill (`SKILL.md` in the skill folder). Give it a PDF/EPUB, an
  article URL, a docs site URL, a YouTube URL or local video, a course folder, or a language course folder
  (one level per item, all levels in one library folder).
- Never edit generated HTML or CSS by hand: edit `../.book-work/NNN-<name>/content/ch-NN.json` and re-render.
  The design gate fails on hand edits.
- Run the library: `docker compose up -d` here (or `python3 .agents/skills/emad-book-to-site/scripts/book_library.py serve`).
- Check everything: `python3 .agents/skills/emad-book-to-site/scripts/book_library.py check`.
- The skill's source of truth is the emad-workflow-kit repository; copies here and in `~/.agents` / `~/.claude`
  are refreshed from it with `book_library.py install-skill`. Improve the skill there, not here.
