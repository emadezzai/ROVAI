# 008 layer-boundaries — Execution Log

## Requirement Traceability Matrix

| AC | User Action | UI / State | API / IPC | Validation / Auth | Service / Domain | DB / Storage | Result / Feedback | Test Seam | Principles Applied | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| AC-01 | Run ESLint on planted cross-layer imports | — | — | `no-restricted-imports` error | `.eslintrc.cjs` 4-zone overrides | — | Forbidden imports fail; shared-subfolder & intra-context pass | `lint-boundaries.test.ts` | encode-lessons-in-structure | DONE |
| AC-02 | Run `npx eslint src --quiet` | — | — | 0 `no-restricted-imports` errors | Moved `onboarding/state`, `types/study`, `study-prompts`, `voice/tts`, `voice/ipc`, `pdf/extract` to `shared/` | — | Zero layer violations | `02-ac02-zero/run.log` | subtract-before-you-add, minimize-reader-load | DONE |
| AC-03 | Complete onboarding walk-through | `onboarding/App.tsx`, `Done.tsx`, `General.tsx` | — | — | `shared/onboarding/state.ts` | `chrome.storage.local['onboarding.completed']` | Onboarding completes & stores flag | `onboarding-full.test.ts` | outcome-oriented-execution, prove-it-works | DONE |
| AC-04 | Build MV3 bundle | — | — | Vite build | `dist/src/onboarding/index.html` scripts | — | Zero background router/logger markers in onboarding chunk | `onboarding-chunks.test.ts` | boundary-discipline | DONE |

## Task Card Execution State

- [x] T-01 Lint rule + rule test (`DONE`)
- [x] T-02 Move onboarding state (`DONE`)
- [x] T-03 Study types + prompt builder to shared (`DONE`)
- [x] T-04 Voice/pdf pure libs to shared (`DONE`)
- [x] T-05 Zero violations + chunk check (`DONE`)
- [x] T-06 Quality gate & pre-push (`DONE`)

## Ponytail Anti-Bloat Log

- Moved pure shared modules (`onboarding/state.ts`, `types/study.ts`, `study-prompts.ts`, `voice/tts.ts`, `voice/ipc.ts`, `pdf/extract.ts`) without adding new dependencies (core ESLint `no-restricted-imports` only).
- Shortcut markers: none (`ponytail:` count = 0).
