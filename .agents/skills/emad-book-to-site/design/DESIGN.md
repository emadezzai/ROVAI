# Design: language courses ("coursebook")

Scope: pages of items with `source_type: language` (`body.lang-course`); every other item keeps the book design.
Source of truth: `templates/book-theme.css` (section "Language courses"), `templates/interactive-engine.js`
(`initLessonPlayer`, `initAudioPlayers`, `initExercises`, `initDialogues`), markup in `scripts/lang_blocks.py`.

## Structure
- Unit opener: full-width field in the unit colour, unit number in English display type, Arabic title, English title, promise.
- Lesson bar (sticky under the top bar): lesson steps (number + Arabic name, done dot), then station tabs of the current lesson.
- One lesson and one station visible at a time; previous/next at the bottom; finishing a lesson ticks it; position kept per page (localStorage + URL hash `#s-2-1/3`).
- No sidebar, one 60rem column, white page.

## Colour
Restrained page (white, ink #16202B, rules #E3E6EA, wash #F3F5F7) plus one committed bookcloth colour per unit (`data-hue` 0–11: blue cloth, teal, brick, violet, ochre, green, magenta, slate, bronze, cobalt, petrol, claret) with a tint and a dark ink variant. Right/wrong: green #1E7F4F / red #C23B3B with tints.

## Type
Readex Pro for Arabic (body 1.02rem, line-height 1.95), Bricolage Grotesque for English words, numbers and the unit number. English inside Arabic is isolated (`<span class="en">`) by the renderer.

## Components
- Exercise: a ruled row block, letter tile (A, B, C from `src`) in the unit colour, title, "kind · book · part" line, items as ruled lines, underline gaps, outlined option chips, filled primary "صحّح".
- Vocabulary: contact sheet of picture tiles, centred word / Egyptian pronunciation (unit colour) / meaning / example.
- Audio: pill player drawn by the engine (play/pause circle, scrub bar filled in the unit colour, time, back 5 s, 0.75×), transcript fold.
- Conversation: script lines (speaker in unit colour); role practice as a chat (yours filled in the unit colour). No synthetic voice, no microphone.
- Grammar: wash sheet, table header in the unit colour, examples on white rows, trap line in red.
- Teacher's notes: folded margin note with a drawn board icon.
- Motion: one station entrance (0.35s, ease-out), disabled with reduced motion.

## Saved work and tracker
- Every exercise saves what the learner did (gaps typed, options tapped, pairs, word order, checked or revealed) into the item's state (`answers`, keyed by page, position and `src`) in localStorage and `/api/state`, so a reload or another browser restores it.
- An exercise is done once checked, or once every tap item is answered; a finished conversation is done. Done exercises show a green "اتحلّ · right of total" tag and a green letter tile.
- Station tabs show done/total; lesson steps show done/total with a thin progress line; a lesson whose exercises are all done is ticked automatically, and the unit is ticked when every lesson is (this feeds the library card's progress).
