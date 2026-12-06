# Chapter blueprint

How to turn one book section into one site section. The goal: the reader finishes the section knowing everything the book section taught, without reading it.

## Page anatomy (`pages/ch-NN.html`)

The scaffold gives you the shell: top bar with progress, contents sidebar, chapter opener, one white reading sheet per source section, recap and footer. You never touch that HTML. You write `content/ch-NN.json` (block types in `scripts/book_render.py`) and render it. Set `hero` to one sentence: what the reader can do or understand after this chapter. Do not use emoji anywhere: the design gives every block its own label and colour.

## Section recipe

Work through the source section in its own order. For every idea, pick the lightest component that makes it stick:

| Source content | JSON block |
|---|---|
| Definition, concept | `p` with the plain-words meaning first, then `callout` kind `analogy` with an everyday comparison. No dictionary phrasing. |
| List of points, steps, rules | `list`, one short item each, key words in `<mark class='hl'>`. |
| Comparison, trade-off, before/after | `sim` with one state per side, or a `table`. |
| Process, flow, architecture | `mermaid`, built in two or three stages when it has many parts. |
| Figure from the book | `fig` with the image id and 2 to 4 lines on how to read it and what it proves. Same position as in the book. |
| Table | `table` with the source values and a `note` saying what to notice. |
| Code | `builder` (long) or `runner` (short, runnable). See `code-teaching-protocol.md`. |
| Worked example with numbers | Show the numbers, step by step, and let the reader change an input when it can run. |
| Warning, common mistake | `callout` kind `warning`: the mistake, why it hurts, the fix. |
| Exercise or review question | `quiz` with a wrong-answer explanation for every option. |

End every long section with at least one thing to do (quiz, simulator or runnable code). End every chapter with a short recap list of what was covered, in the book's order.

## Voice

Egyptian colloquial, as a friend who already knows the topic explaining it at a table. Direct: say what the thing does, then why it exists. Short sentences. English technical terms stay English in `<span class="en">`, explained the first time they appear. Numbers, names, versions, commands and quoted API names are copied exactly from the source. Full rules: `references/voice-and-bidi.md`.

Do not write: translated sentences that follow the English word order, "في هذا الفصل سنتناول", dictionary definitions, motivational filler, a summary that replaces the details.

## Depth rule

The source section's words are the floor for information, not for length. A tight section may explain in fewer words than the book, but the coverage gate expects roughly a quarter of the source word count at minimum, and teaching code or figures usually pushes you well above it. If a section feels short, you probably skipped an example, a caveat or a figure.

## Do not

- Invent facts, versions or API behavior the book does not state. If the book is out of date or wrong, keep its claim and add a clearly marked note.
- Merge chapters or reorder sections to "improve" the flow.
- Edit page HTML or CSS, add inline styles, fonts or emoji. The design gate fails on all of it.
- Waive a figure or listing because it is hard.
