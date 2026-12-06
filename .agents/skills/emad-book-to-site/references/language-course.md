# Language courses: one level = one all-in-one interactive book

For a folder like `Language Hub/` (levels `starter`, `1` … `5`, each with SB, WB, keys, TB, audio, video,
worksheets, tests). The same rules hold for any other course or language: parts are found by role, a missing
part only switches off what depends on it, and nothing stops because a course has no TB, no video or no WB.

The goal: the learner never opens the original. Every lesson page holds the Student's Book lesson, its Workbook
lesson, its audio and video where the book plays them, its grammar and vocabulary hub pages, its worksheet, the
teacher's notes, and the unit test, all re-taught in Egyptian Arabic and all answerable on the page.

## The source may be deleted after extraction

`lang_course.py extract` copies everything the site will ever need into the work dir: every page of every PDF as
an image at 200 dpi (`pages/<doc>-NNNN.jpg`), its text (`text/<doc>-NNNN.txt`), a copy of every PDF
(`source/<doc>.pdf`, so `crop` cuts sharp pictures at 300 dpi forever; `--no-keep-pdfs` skips it), every audio and
video file (`media/`), docx text, figures. Tools come from `book_setup.py` (step 0). Scaffold copies the used images and all media into the item (`NNN-<name>/assets/`, `media/`).
After extraction, tell the user in one line that the source folder may be deleted. Never point a page at the
source folder; the coverage gate fails on any `src` outside the item or any missing file.

The library is a git repo: item `media/` folders are large. Make sure `.gitignore` of the library ignores
`*/media/` unless the user asks for media in git (they keep the library on backup drives).

## Pipeline

```bash
SK=<skill>/scripts
python3 $SK/book_setup.py --source "<course folder>"                    # installs PyMuPDF etc. if missing; continue on READY
python3 $SK/lang_course.py scan "<course folder>"                       # levels and roles, what exists, what is missing
python3 $SK/book_init.py "<Course> <Level>" --type language --folder "<Course>" \
  --title-ar "..." --author "<publisher>" --blurb "..." --tags "english, language-learning, a1, ..." --json
python3 $SK/lang_course.py extract "<course>/<level>" --out "<work-dir>" --title "<Course> <Level>"
#   review <work-dir>/course-map.json against pages/*.jpg, fix it, set "confirmed": true
python3 $SK/lang_course.py build "<work-dir>"
python3 $SK/book_scaffold.py "<work-dir>" "<item-dir>"
#   per lesson: read, crop, author content/ch-NN.json, render, gates (below)
```

One item per level, all in the same library folder (`--folder`), so the home page shows one folder with the
levels inside. The reader can still move items between folders by drag and drop.

## Review the map before anything else

`course-map.json` is a proposal built from lesson ids printed on the pages (`1.2`, `Lesson 3.1`), unit
openers (`OBJECTIVES`), `Unit N Review`, named parts (`Café Hub`), track numbers printed next to exercises
(`1.7` -> `Track_1.7.mp3`), unit numbers in file names (`_U4`, `Unit_4`, `Units_1–3`). Open the page renders and
check, per unit:

- every SB page is in the right section; hub pages at the back (Grammar Hub, Vocabulary Hub, Communication Hub,
  audio scripts) are attached to the lesson they name;
- WB, TB, key and worksheet pages sit with the matching lesson;
- every track sits in the section whose page prints its number (`media_guessed` lists tracks placed by order
  only: check those pages);
- videos and their scripts/worksheets sit in the video or Café part; unit and range tests close their unit;
- the unit titles are right (fix `title`).

`build` refuses an unconfirmed map, any media file placed twice or not at all, and section ids that are not
`N.K`. Junk audio (credits, publisher jingles) is placed in the last chapter and waived in `dropped.json`.

## Read a lesson exactly

```bash
python3 $SK/lang_course.py audit "<work-dir>" --section 1.1      # pages, lettered exercises, tracks, what is authored
python3 $SK/lang_course.py pages "<work-dir>" --doc sb --from 10 --to 11
```

Look at every page image of the section (SB, WB, hub pages, TB pages, keys). Text extraction breaks exercise
layouts (`1C na` for `China`), so the image is the truth and the text is a helper. Answers come from the keys.

## The page the learner sees (coursebook design)

Language items have their own look (`body.lang-course`, documented in `design/DESIGN.md`): a unit colour field,
a sticky lesson bar (one lesson on screen at a time) and station tabs inside each lesson, previous/next at the
bottom. Stations are made from the `h` blocks: content before the first `h` is the Student's Book station, each
`h` starts a new one. Give every lesson clear stations, in the book's order, e.g. `h` "القواعد (Grammar)",
"اتكلم (Speaking)", "الورك بوك (Workbook 2.1)", "تدريب إضافي (Worksheet 2.1)"; a station should hold one job
(about 3 to 10 exercises), never the whole lesson. Write titles as "عربي (English)": the renderer splits the
English into its own line and isolates English inside Arabic so brackets never flip.

Work is saved and tracked by the engine, no authoring needed: answers are restored on reload and in other
browsers, each exercise shows when it is solved, stations and lessons show done/total, and lessons and the unit
tick themselves when every exercise is done. Keep `src` stable when editing content (it is part of the saved key).

There is no synthetic voice and no microphone: the learner hears only the book's real audio and video. Never
promise "اسمع" on a word unless a real track plays it.

## Lesson blueprint (same order as the book)

| In the book | On the page |
|---|---|
| Lesson title, objectives | `title_ar`, `hero` (what you can say/do after it), a short `p` in Egyptian Arabic with a joke or an analogy when it helps |
| Vocabulary set (pictures + words) | `vocab` frame: picture (cropped from the page), word, Egyptian pronunciation in Arabic letters, meaning, example. Ten words = ten cards side by side, never a list far from its picture |
| Picture, map, form, poster | `lang_course.py crop` then `fig` (or `ex` `img`) with 2 to 4 lines on how to read it |
| Listen / track number | `audio` with the track at that exact place, what to listen for, and the transcript (`script`) from the audio scripts |
| Exercise A, B, C … | one `ex` per exercise, `src` = `SB 1.2 B` (`WB`, `WS` worksheet, `VW` video worksheet, `TEST`), same items, same answers as the key. Pick the kind that keeps the task: gap, choose, tf, match, order, stress, sort |
| Speak / conversation / role play | `dialogue`: the book's lines, roles, Arabic meaning, wrong options for practice, `accept` keywords for free answers. Personal tasks ("use your name") become a dialogue with your own example and loose `accept` |
| Grammar box + Grammar Hub | `grammar` frame (rule in Egyptian Arabic, the book's table, the book's examples with meaning, the trap in `watch`), then the hub exercises as `ex` |
| Pronunciation | explanation + `stress` / `sort` exercises with the track |
| Useful phrases / functional language | `phrases` (sentence + meaning; no Arabic-letter pronunciation for sentences) |
| Teacher's Book notes | `teacher` block per part: what the teacher does and why, and `tip` = how the learner uses it alone and the CELTA idea behind it (drilling, CCQs, PPP, ICQs, eliciting) |
| Workbook lesson | heading "الورك بوك" in the same section, every WB exercise as `ex` with its track |
| Worksheet | "تدريب إضافي" in the same section, every worksheet exercise as `ex` with `src` `WS …` |
| Video (Café Hub / Video Hub) | `video` (subtitled twin becomes the on-screen-captions button), `script`, then every comprehension/worksheet exercise |
| Review / test | every task as `ex` with the test audio; answers from the test key |
| The original page | optional `page` block (collapsed) for comparison, never instead of re-teaching |

Arabic-letter pronunciation (`say`) is for words and short phrases only (max 3 words): `car` -> `كار`,
`architect` -> `آركيتكت`. Sentences get meaning, audio and the speak button, never transliteration. Explain the
trap (silent letters, stress, linking `Where is` -> `ويرِز`) in a `callout` or `watch`.

Voice: the friend who already passed the course, Egyptian colloquial, short sentences, jokes and comparisons
where they make a rule stick ("زي أول يوم في الجيم"). English the learner must read stays English; the
explanation around it is Arabic. Full voice rules: `voice-and-bidi.md`.

## Quality gates (a lesson is done only when all pass)

`book_design_gate.py` (schema: answers present and consistent, `say` Arabic letters and short, ids exist) and
`book_coverage.py --chapter N --update-progress`, which for language courses also fails when:

- any audio/video of the section is not on the page where the book plays it;
- interactive exercises are fewer than 75% of the source's lettered exercises (SB, WB, worksheet, video
  worksheet, test, each counted separately), by distinct `src`;
- a part with TB notes has no `teacher` block;
- a lesson has fewer pictures than half its SB pages (crop the book's pictures);
- the unit's wordlist words are not on vocab cards (90%);
- exercise answers are not in the course answer keys (60% per exercise), unless the exercise says why in `own`;
- the explanation is thin (words vs source), mostly not Arabic, or a file is missing or outside the item.

Waivers live in `dropped.json` or, one file per chapter, in `dropped.d/ch-NN.json` (use these when several
builders work in parallel). Exercise coverage: interactive blocks (distinct `src`) plus waivers must reach 90% of the source's lettered
exercises per book (SB, WB, WS, VW, TEST) in every section. Waivers are per exercise, never per section:
`"2.2:WB Listening C": "pair-speaking: ask your partner about his free time"`, with a reason that starts with
`pair-speaking`, `open-writing`, `duplicate` or `miscount` (a letter the counter took for an exercise) and says
why; at most a quarter of a section's exercises. Speaking tasks become `dialogue` blocks rather than waivers.
Blanket section waivers (`"2.2:wb-exercises"`) fail the gate. Other waivers (`"1.3:images"`, `"1.3:teacher"`)
still take a reason. Never waive to save effort.

## Reviewer pass (independent check)

When subagents are allowed, give a fresh reviewer the section id, `audit` output, the page images and the
rendered page, with one question: "what does the book teach or ask on these pages that the page does not?"
It answers with a list (missing exercise items, wrong answers, a track in the wrong place, a picture without its
words, a TB note not used). Fix every item, re-render, re-run the gates. Without subagents, do the same pass
yourself with `audit` and the page images, item by item.

## Size of the job

A level is roughly 12 units × 5 parts plus reference and tests. Work one section per pass, in order; state
lives in `progress.json`. With parallel subagents give each one unit (its `ch-NN.md`, this file, the page
images) and run the gates yourself on return. Report per unit: sections done, exercises, tracks, waivers.
