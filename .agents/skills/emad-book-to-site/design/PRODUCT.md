# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
One Egyptian adult learner (the library owner), studying English textbooks alone at a desk or on a phone, preparing for CELTA. Reads Egyptian Arabic explanations, answers English exercises.

## Product Purpose
Each level of a language course (Student's Book, Workbook, keys, Teacher's Book, audio, video, worksheets, tests) becomes one interactive book in a local library (http://localhost:10001). Success: the learner never opens the original; every exercise is answerable on the page and checked instantly.

## Capabilities and Constraints
Static HTML generated from content JSON by the skill's scripts; one locked stylesheet and engine shared by every item; no build step, no framework. RTL Arabic page with English islands. Works offline except web fonts. Progress stored via /api/state.
Confirmed decisions (2026-11-23): no synthetic (computer) voice anywhere and no microphone input; only the book's real audio/video. A unit shows one lesson at a time, split into stations (vocabulary, listening, grammar, speaking, workbook) with previous/next. Look: "modern textbook", allowed to differ from the rest of the library.

## Evidence on Hand
The built level 009-language-hub-starter (14 chapters, 221 media files) in ~/Desktop/Library.

## Product Principles
- The book's own material leads; explanation serves it.
- One thing at a time: a lesson, then a station, then an exercise.
- Answer by tapping first, typing second.
- Real audio only.
