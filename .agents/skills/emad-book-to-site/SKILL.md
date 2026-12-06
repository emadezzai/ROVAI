---
name: emad-book-to-site
description: "Standalone skill: turn any learning source into a complete multi-page interactive website in Egyptian Arabic inside the user's library (~/Desktop/Library, one port, http://localhost:10001). Sources: a book (PDF/EPUB, any length), an article URL, a whole documentation site, a video (YouTube or local, even 24 hours), a YouTube playlist or online video course (one video per chapter), a local course folder (videos, PDFs, notes, code, screenshots), or a language course (Student's Book, Workbook, keys, Teacher's Book, class/workbook audio, videos, worksheets, tests: each level becomes one all-in-one book where every lesson holds its exercises, audio and video in place, auto-checked, explained in Egyptian Arabic). Also handles learn/update requests by saved book or playlist name, rechecking its saved source for new and changed videos. Same structure and order as the source, its own images or video frames, line-by-line code teaching, quizzes, one locked design for every item, tags and folders (drag and drop) in the library, every file copied into the item so the source can be deleted, and gates that prove nothing was skipped. Use when the user hands over a source and wants to learn it through an interactive site instead of reading or watching it."
---

# Emad Book to Site (`emad-book-to-site`)

Input: a book, an article, a documentation site, a video, playlist, online course, or a course folder. Output: a new numbered item in the **library** `~/Desktop/Library/NNN-<name>/`, shown as a cover on the library home page and served with every other item on one port (`http://localhost:10001`). The item is the source **re-taught**, not translated and not a presentation: same chapters, same order, same examples, explained in Egyptian Arabic with interaction, so the user never needs to open the original.

Everything this skill needs is inside this folder: scripts, templates (theme, engine, library, Docker), references. The emad-workflow-kit repository is the source of truth. Copies are installed globally (`~/.agents/skills/` and `~/.claude/skills/`, so every agent on the machine has it) and inside the library project (`~/Desktop/Library/.agents/skills/` and `.claude/skills/`, so the library is a self-contained learning project with its own `AGENTS.md`). After changing the skill in the repo, refresh all four with `python3 SK/scripts/book_library.py install-skill`.

## Non-negotiables

1. **Same structure as the source.** A playlist or online video collection is ONE book with ONE chapter per video, in playlist order on first import; video subchapters/time slices are sections inside that chapter. Updates retain chapter IDs and append newly discovered videos. Book chapters, an article's headings, a docs site's page order, a video's own chapters (or time slices), a course's folders and lessons. A reader can open the source next to the site and find the same place.
2. **Replace the source, do not retell it.** Every idea, example, number, definition, warning and exercise survives. Cut padding, repetition, filler, sponsor reads and marketing, never information. Unsure whether it matters: keep it.
3. **Every figure appears** (book figures, article and docs images, video frames, course screenshots) where the source shows it, with a short Egyptian-Arabic reading of what it shows. Waive only decorative or duplicate images, with a reason. A video with no usable frames is taught from its transcript alone.
4. **Code is taught the way a developer types it**: a few lines at a time, each step explained, until the program is whole. See `references/code-teaching-protocol.md`.
5. **Egyptian colloquial voice, direct and concrete.** Technical terms stay in English inside `<span class='en'>` and are explained the first time. Rules: `references/voice-and-bidi.md`.
6. **Interactive, not decorative.** Each long section ends with something the reader does. See `references/chapter-blueprint.md`.
7. **One design for everything (design lock).** The look lives only in `templates/book-theme.css` (books, every source type and the library home), `templates/book-nav.js`, `templates/library.js`, `templates/interactive-engine.js` and the markup in `scripts/book_scaffold.py` / `scripts/book_render.py`. You write content JSON, never HTML or CSS: no inline styles, no extra stylesheets, no other fonts, no emoji, no per-item tweaks. `book_design_gate.py` regenerates every page from the JSON and fails on any difference, so different agents produce identical-looking items. To change the design, change the templates; every item changes together.
8. **Proven, not claimed.** A chapter is finished only when the design gate and `book_coverage.py` pass for it; the item is finished only when `book_coverage.py --full` passes.

## Source types

`scripts/source_extract.py` detects the type (or force it with `--type`) and writes the same work-dir format for all of them, so every later step is identical.

| Type | Give it | Chapters / sections | Images | "Page" means |
|---|---|---|---|---|
| `book` | `.pdf`, `.epub` | the book's TOC (or headings) | figures, rendered vector diagrams | book page |
| `article` | one URL, or a local `.html` / `.md` / `.txt` | the article / its `<h2>` headings | the article's images, in order | (one article) |
| `docs` | the docs start URL | one chapter per page (<=40 pages) or per top-level path group | every page's images | docs page number |
| `video` | YouTube (or any yt-dlp site) URL, or a local video | the video's own chapters, else `--chapter-minutes` slices; sections every `--section-minutes` | frames every `--frame-every` s, pulled from the stream (no full download) | minute |
| `playlist` | YouTube playlist URL (including watch URLs with `list=`), or a supported online video collection URL with `--type playlist` | one chapter per video; video segments become sections | video frames | lesson number |
| `course` | a local folder | subfolders / their files (lessons), natural order | screenshots, PDF figures, video frames | lesson number |
| `language` | a language course level folder (SB + any of WB, keys, TB, audio, video, worksheets, tests) | one chapter per unit; its lessons, Café/video part, review and test are sections; WB, TB, hub pages, keys, worksheets and media join their lesson | pictures cropped from the stored page renders | SB page |

Source notes:
- **Docs** crawl stays under the start URL's path on the same site, follows link order, respects `robots.txt`, stops at `--max-pages` (200). If the docs are bigger, run it per section of the site and say so.
- **Playlists / online courses**: enumerate every video, including older ones, and extract each as a chapter. Read the update reference before extraction. Restricted/private/deleted videos must be reported; never invent their lessons or silently mark them covered.
- **Video**: transcript from the original-language subtitles (manual, then automatic), then English, then Arabic. A 24-hour video is fine: it becomes ~48 chapters of 30 minutes with 10-minute sections; work through it chapter by chapter like a long book. Automatic captions misspell names and terms: fix them from context while explaining. Local videos use a sidecar `.srt/.vtt`, embedded subtitles, or local whisper.cpp (`--whisper-model /path/ggml-base.bin`); never upload audio to an outside service. Videos without any transcript cannot be taught: tell the user.
- **Language courses**: use `scripts/lang_course.py` (scan, extract, build, crop, audit) and follow [references/language-course.md](references/language-course.md). One level = one item, all levels in one library folder (`book_init.py --folder`). `source_extract.py` refuses a folder with a Student's Book and points here.
- **Course folders**: videos, `.pdf`, `.epub`, `.md`, `.txt`, `.html`, `.ipynb`, code files and images are read; anything else is listed as a warning. Lessons keep the folder's numbering.
- Explain in Egyptian Arabic whatever the source language is; the coverage gate uses 0.15 (not 0.25) of the source words for spoken transcripts, which are wordier than writing.

## Pipeline

All scripts live in `scripts/`; `SK` below means this skill's directory.

### 0. Set up the tools (always, before anything else)

```bash
python3 SK/scripts/book_setup.py --source "<file | folder | URL>"     # add --scanned for a scanned PDF, --whisper for a local video without subtitles
```

It detects the source type, checks every tool that type needs (PyMuPDF, ffmpeg/ffprobe, yt-dlp, youtube-transcript-api, ocrmypdf, whisper.cpp) and installs what is missing with the Python that runs the scripts (pip in a virtualenv, `pip --user` otherwise, Homebrew / apt / winget for command line tools). Continue only on `READY`. On `NOT READY`, give the user the printed install command and stop; never extract with a missing tool or work around it. PyMuPDF may compile for several minutes on a new Python: wait for it.

### 0.1 Resolve create versus update

Read [references/playlist-updates.md](references/playlist-updates.md) for any playlist, online video course, or request such as “learn: اعمل update لـ Eric Tech”. `learn` is a natural-language invocation of this skill, not a separate installed skill. Resolve the existing book before creating anything. A saved playlist is a continuing book, not a new book on each run.

### 1. Add the item to the library

```bash
python3 SK/scripts/book_init.py "<name>" --type <book|article|docs|video|playlist|course> --title-ar "<Arabic title>" \
  --author "<author / channel / site>" --blurb "<one Arabic sentence, max 220 chars>" --tags "<3-8 tags>" \
  --source-ref "<path or URL>" --json
```

The library is `~/Desktop/Library/`: `index.html` (home page: a cover per item with its type, search, tag filter, reading progress), `shared/` (the one copy of the theme and scripts), `docker-compose.yml` + `docker/` (serving), `AGENTS.md` / `CLAUDE.md` (project instructions), one `NNN-<name>/` folder per item numbered by the items already there, and the skill in `.agents/skills/` and `.claude/skills/`. `book_init.py` creates the item folder and a hidden work dir `~/Desktop/.book-work/NNN-<name>/` (outside the library) and prints both paths. If Desktop access is blocked, ask the user to allow it.

Tags drive the library filter, so every agent tags the same way: **3 to 8 tags, lowercase English kebab-case** (`machine-learning`, `python`, `system-design`), whatever the source language. One tag for the field, the rest for the main topics, reusing tags the library already has (the tag bar on the home page) before inventing new ones. Fix a card any time: `python3 SK/scripts/book_library.py meta "<item-dir>" --tags "..." --blurb "..."`.

Every item is self-contained: scaffold copies the images a page uses and every audio/video file into the item (`assets/`, `media/`), and the coverage gate fails on a missing file or a path outside the item. The source may be deleted once extraction is done (say so to the user).

The library home groups items in **folders**: `--folder "<name>"` (or `book_library.py meta ITEM --folder`) sets where an item starts; the reader creates, renames and deletes folders and moves items by drag and drop or the card's «نقل» menu, and the layout is shared by every browser through `/api/state?key=_library`.

### 2. Extract and review the map

```bash
python3 SK/scripts/source_extract.py "<file | folder | URL>" --out "<work-dir>" --title "<name>"
```

Tools come from step 0 (`book_setup.py`): PDF needs PyMuPDF; a scanned book needs `ocrmypdf` first (`--scanned`); video needs `yt-dlp` and `ffmpeg`. The work dir holds `chapters/ch-NN.md` (full text in order with `[[IMG ...]]`, `[[code-NNNN]]` and, for video, `[hh:mm:ss]` markers), `images/`, `chapters.json`, `images.json`, `code.json`, `meta.json`, `book-map.md`, `progress.json`.

Open `book-map.md`. Check that the structure matches the source's real outline, that image and code counts look plausible, and that warnings are handled. Books with a wrong outline: write a `chapters.json` override and re-run `book_extract.py` with `--chapters-json`. Boilerplate (publisher pages, cookie banners, "subscribe" segments, site footers) goes into `dropped.json` with a reason. Tell the user the chapter count and the plan in two lines, then continue.

### 3. Scaffold

```bash
python3 SK/scripts/book_scaffold.py "<work-dir>" "<item-dir>"
```

Refreshes `<library>/shared/`, copies every non-decorative image into `assets/`, writes the item's `index.html` and one `pages/ch-NN.html` per chapter, and refreshes the library home. Pages are always regenerated (chapters with content JSON are rendered from it), so re-running is safe and hand edits never survive. Location labels follow the source: book pages, docs pages, minutes, lessons.

### 4. Build chapter by chapter, in order

For each chapter, until it passes:

1. Read **only** `chapters/ch-NN.md` and look at its images or frames. Read the whole chapter before writing.
2. Author `<work-dir>/content/ch-NN.json` (or several `ch-NN.partK.json`, merged in name order). Block types are documented at the top of `scripts/book_render.py`; the language blocks (`audio`, `video`, `vocab`, `ex`, `dialogue`, `grammar`, `teacher`, `phrases`, `page`) at the top of `scripts/lang_blocks.py`, usable by every source type. Follow `references/chapter-blueprint.md`; every image is a `fig` block, every listing a `builder` (or `runner`) block following `references/code-teaching-protocol.md`. Write the Arabic chapter title, the hero promise and a recap list.
3. Render: `python3 SK/scripts/book_render.py "<work-dir>" "<item-dir>" N`.
4. Design gate: `python3 SK/scripts/book_design_gate.py "<work-dir>" "<item-dir>"`. It must say PASS.
5. Coverage gate: `python3 SK/scripts/book_coverage.py "<work-dir>" "<item-dir>" --chapter N --update-progress`. Fix every problem before moving on.

Chapter state lives in `progress.json`, so a stopped run resumes at the first chapter that is not `done`. Long sources will not fit in one context: one chapter per pass, re-reading `progress.json` and `book-map.md` instead of relying on memory. When the host supports parallel subagents and the user allows them, give each subagent one chapter (its `ch-NN.md`, this file, the references) and run both gates yourself on return.

Waivers go in `<work-dir>/dropped.json` as `{"img-0003": "publisher logo", "code-0004": "repeated in code-0005", "4.2": "sponsor segment"}`, each with a reason. Never waive a section to save effort.

### 5. Finish and open the library

```bash
python3 SK/scripts/book_coverage.py "<work-dir>" "<item-dir>" --full
python3 SK/scripts/book_library.py check
```

The library runs in Docker on one port and stays up across restarts:

```bash
cd ~/Desktop/Library && docker compose up -d
```

Without Docker: `python3 SK/scripts/book_library.py serve --port 10001`. Open `http://localhost:10001/`, find the new cover, and check by eye a code-heavy and an image-heavy chapter: images load, builder steps advance, quizzes answer, nothing overflows at phone width. After changing the skill, refresh every installed copy: `python3 SK/scripts/book_library.py install-skill`.

## What the gates enforce

- **Design gate**: shared files equal the templates; no item has its own CSS/JS; content JSON uses only known blocks, allowed inline tags and classes, no `style`, no emoji; every page equals the rendered design; every library card has an Arabic title, a blurb, a valid type and 3-8 kebab-case tags; the library home and Docker files are current.
- **Coverage gate**: every chapter page and section exists and is `done`; every image, audio and video file is inside the item; each section has enough explanation for its source length, is mainly Arabic outside `.en` and code, and has an interactive element when long; every non-decorative image is placed or waived; every code listing is reproduced (90% of lines), long listings go through a `builder` with steps of 8 lines or fewer; each chapter has enough quizzes. Language courses also need every track/video placed, an interactive exercise for at least 75% of the source's lettered exercises (SB, WB, worksheet, test), a teacher block where the TB has notes, the book's pictures, every wordlist word on a vocab card, and answers that match the answer keys.

Passing the gates is necessary, not sufficient. Read your chapter once as the reader who will never open the source: if a question the source answers is unanswered on the page, add it.

## Emad output and next step

**Standalone skill.** Output: the item under `~/Desktop/Library/NNN-<name>/` with its library card, green gates, and a short report of structure, counts and waivers.

- **On pass:** give the user `http://localhost:10001/` (run `docker compose up -d` in the library if it is not up) and the report.
- **On gap/fail:** keep building the failing chapters. Never present a partly built item as finished; say which chapters are done and which are pending.

### Output & Token Discipline

Keep progress messages to one line per chapter. Do not paste page HTML or transcripts into chat.

## Summary

State the source and its type, chapter count, images placed, code listings taught, waivers with reasons, and the final gate results.

A green coverage run is the finish line; a handoff note is never a substitute for executed evidence.
