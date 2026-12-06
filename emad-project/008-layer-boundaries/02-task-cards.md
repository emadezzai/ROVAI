# 008 layer-boundaries — Task Cards

Read first: spine, `02-architecture.md`. Requires 004+005 merged. `python3 tools/emad.py enter action 008-layer-boundaries`.

- [x] T-01 Lint rule + rule test (foundation, expect red lint); depends on: 004, 005; references: D-01, D-02, D-05, AC-01.
  - Implementation: add overrides per arch §4 to `ROVAI/.eslintrc.cjs` (merge with 005's SDK override for UI dirs).
  - Test: extend `ROVAI/tests/unit/lint-boundaries.test.ts` (created in 005) with zone matrix incl. allowed `../shared/voice/tts`.
  - Verify: V2. Expect `npm run lint` to list the remaining violations (save as baseline log in `verification/02-ac02-zero/before.log` via evidence.py run).

- [x] T-02 Move onboarding state; depends on: T-01; references: D-03, AC-03.
  - Location: `git mv ROVAI/src/background/onboarding/state.ts ROVAI/src/shared/onboarding/state.ts`; update `ROVAI/src/onboarding/App.tsx:12`, `ROVAI/src/onboarding/steps/Done.tsx:2`, `ROVAI/src/options/sections/General.tsx:74`, `ROVAI/src/background/onboarding/trigger.ts`, tests `ROVAI/tests/unit/onboarding-state.test.ts:8`, `ROVAI/tests/unit/onboarding-nav.test.tsx:5`.
  - Test: those unit tests + `tests/integration/onboarding-full.test.ts`.
  - Verify: V3. Evidence: `verification/03-ac03-onboarding/` (screenshot + `evidence.py snapshot` of `chrome.storage.local` before/after completion).

- [x] T-03 Study types + prompt builder to shared; depends on: T-01; references: D-04, AC-02.
  - Location: new `ROVAI/src/shared/types/study.ts`, `ROVAI/src/shared/study-prompts.ts`; edit `ROVAI/src/content/transcript.ts`, `ROVAI/src/content/linkedin-study.ts`, `ROVAI/src/shared/yt-chapters.ts:6`, `ROVAI/src/sidecar/App.tsx:26,29`, `ROVAI/src/sidecar/hooks/useCourseStudy.ts:2`, `useSectionStudy.ts:2`, `useVideoStudy.ts:9-11`.
  - Test: `npx vitest run tests/unit/course-transcript.test.ts tests/unit/course-study.test.tsx` + grep tests importing moved symbols and repoint.
  - Verify: V2.

- [x] T-04 Voice/pdf pure libs to shared; depends on: T-01; references: D-06, AC-02.
  - Location: `ROVAI/src/voice/tts.ts` → `ROVAI/src/shared/voice/tts.ts`; pure exports of `ROVAI/src/voice/ipc.ts` → `ROVAI/src/shared/voice/ipc.ts` (leave UI `sendVoiceMessage` re-exported from `voice/ipc.ts`); `ROVAI/src/pdf/extract.ts` → `ROVAI/src/shared/pdf/extract.ts` after checking it has no UI/chrome-page dependency. Update `ROVAI/src/background/handlers/voice.ts:5-6`, `ROVAI/src/background/tools/get-url-content.ts:3`, and every UI importer.
  - Test: `tests/unit/*voice*`, `tests/integration/voice-tts.test.ts`, pdf tests found via grep.
  - Verify: V2.

- [x] T-05 Zero violations + chunk check; depends on: T-02..T-04; references: AC-02, AC-04.
  - Implementation: `npm run lint` clean; extend `ROVAI/tests/unit/build.test.ts` to assert onboarding chunk does not contain the string `onboarding/trigger` / other background module ids (pick a marker unique to background code, e.g. a log scope name like `createScopedLogger('router')`).
  - Evidence: `verification/02-ac02-zero/run.log`, `verification/04-ac04-chunks/run.log`.

- [x] T-06 Quality gate & pre-push; depends on: T-01..T-05; references: all ACs.
  - Implementation: full emad-03-action chain; `tools/emad.py finish 008-layer-boundaries` READY; `04-owner-proof.md`. No push without "Okay, push".
