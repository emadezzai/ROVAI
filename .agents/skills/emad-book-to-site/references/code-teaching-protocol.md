# Code teaching protocol

Teach code the way a developer writes it: one thought at a time, understanding each line before the next, until the whole program exists. The reader never meets a wall of code.

## Choose the component

- **Short and runnable in the browser** (Python via Pyodide, JS, HTML/CSS, Vue; roughly under 12 lines): `.live-runner`. Still explain it line by line underneath in a short `chunk-list`. Set the runner's `id` to the listing id.
- **12 lines or more, or not runnable in a browser** (backend code, config, Odoo, shell sessions, multi-file projects): `.code-builder`. Mandatory. Put the listing ids in the builder's `ids` (several if one builder teaches listings that belong together).

JSON shape: the `builder` and `runner` blocks in `scripts/book_render.py`. Each builder step is `{"title", "why", "steps": [...], "alternative", "code"}`.

## Splitting rules

1. Each builder step adds **at most 6 lines** (the gate hard-fails at 9). Split at thoughts, not at line counts: a definition line, a loop header with its body, one condition with its branch.
2. Order steps the way you would type the program from an empty file: the smallest thing that does something first, then each addition. Not necessarily the order the book prints it, but every source line must appear by the end.
3. The concatenation of all step `code` values must reproduce the book's listing (the gate checks 90% of lines). Keep names, strings and numbers exactly as the book has them.
4. A listing continued across several book listings stays one builder when it is one program, or separate builders when each stands alone.
5. If the book shows a listing and then a fixed version of it, teach both: the broken one first, then the change as a step.

## Per-step content (Egyptian Arabic)

- `title`: what this step adds, in a few words.
- `why`: why we need it now. The problem that exists before these lines and is solved by them.
- `steps`: one item per line or tight line group, in order. Say what each line does and what value it holds at that moment. Name the thing it connects to (a variable defined earlier, the function it calls).
- `alternative`: the other way to do it and why the book's way is chosen. Use only when the book or common practice gives a real alternative. Write the book's reason, do not invent one.
- `code`: only the new lines of this step. The engine assembles the running program.

Also state, where it helps, what the reader would see if the line were removed or changed, and what the output is.

## After the builder

Add one `.quiz-card` that asks about behavior ("what prints?", "what breaks if we remove X?"), not vocabulary. For runnable code add a challenge: "change X so that Y" next to a live runner.

## Anti-patterns

- Pasting the listing in a `<pre>` with Arabic comments between lines.
- One giant step called "الكود كامل".
- Steps explained by restating the code ("بنعمل متغير اسمه x") instead of saying what it is for.
- Dropping the boring lines (imports, closing brackets, config). If a line is in the book, it is in a step.
