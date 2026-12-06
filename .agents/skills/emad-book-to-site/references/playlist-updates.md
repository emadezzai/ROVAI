# Playlist books and updates

## Requests and identity

- “حوّل playlist دي لكتاب اسمه Electric”: create one library book named Electric, persist the original collection URL in `manifest.json.source_ref`, and extract with `--type playlist`. Every video is one chapter; its internal outline becomes sections. Retain the current chapter blueprint, Egyptian Arabic teaching, code walkthroughs, interaction and coverage gates. Do not replace the established teaching methods with transcript dumps or summaries.
- “learn: اعمل update لـ Eric Tech” / “حدّث Electric”: find the existing book by title, Arabic title, folder or saved alias, retrieve its saved source URL and work directory, then update that same item. A URL can also identify its existing book. Never interpret an update as a new import.
- If a name matches multiple books, show their names and request the intended one. If none matches, ask for the book/source; do not guess a channel URL. An existing single-video URL remains a single-video book unless the user supplies a collection.
- For course pages supported by yt-dlp, use `--type playlist`. For other course pages, inspect the authorized page and enumerate its lesson URLs in source order using available tools, retaining exact lesson identity; do not pretend every arbitrary website is supported by the extractor. Never bypass login/paywalls or fetch private material without access.

## Refresh workflow

Run:

```bash
python3 SK/scripts/book_update.py "Eric Tech"
# Optional explicit replacement URL:
python3 SK/scripts/book_update.py "Electric" --source "https://www.youtube.com/playlist?list=..."
```

Use `scripts/book_update.py --help` for options. Resolve and extract to staging before changing existing source data. Never run `source_extract.py --out` directly on an existing book: extraction is not an update reconciler and can replace chapter identities.

On every update enumerate the full collection, including older videos; compare stable video identities and extracted content, not just the playlist count or upload dates. Keep existing chapter IDs, authored JSON and reader progress for unchanged videos. Add newly discovered videos (including old uploads added later) as new chapters. Playlist reordering alone must not reassign old chapter URLs or progress; preserve existing chapter numbering and append additions in current source order.

For changed transcripts, titles or teaching material, mark that chapter pending and revise its explanation. Preserve its prior published page until its replacement passes both gates; author and validate replacements in a temporary site before publishing them. Do not scaffold placeholders over the published changed chapter. The update backup retains prior authored JSON. Report videos removed from the collection or temporarily inaccessible; retain their existing chapter and explanation. Extraction failure must leave the existing book intact. Missing subtitles are a gap, never permission to fabricate a lesson. Record the per-video map and update result for future runs. Legacy playlist books without saved video identities require an explicit, verified mapping to their existing chapters before updating; never guess by title or overwrite them.

After reconciliation, continue the ordinary scaffold/author/render pipeline for new or changed chapters. Keep the same teaching depth and methods as other books. Run design and full coverage gates, library check, then a Playwright regression: the same library card opens the book; old chapter URLs and progress survive; new chapters appear in contents and open; quizzes/builders work at desktop and phone width. Check the actual UI and save a screenshot. No duplicate book/card on update.

Do not describe discovery or extraction alone as a completed update. If teaching or gates are pending, state which chapters remain. Finish with the book URL, the number of new/changed/unchanged/unavailable videos, and a short instruction telling the user which chapter to open and what changed.
