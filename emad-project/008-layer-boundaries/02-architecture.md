# 008 layer-boundaries — Architecture & Contracts

Status: CONFIRMED · Inherits: spine AD-07, AD-09, AD-10 · Upstream: 004, 005 (must be merged first; they remove 2 violations and add the SDK ban override)

## 1. Topology (target)
```mermaid
flowchart BT
  shared[shared/]
  bg[background context] --> shared
  pg[page context: content/, inline/] --> shared
  ui[UI context: sidecar, ntp, options, onboarding, overlay, pdf, voice, export] --> shared
  ui -. IPC .-> bg
  pg -. IPC .-> bg
```

## 2. Caller usage sketch (after moves)
```ts
// sidecar/hooks/useVideoStudy.ts
import type { ChapterMarker, TranscriptSegment, VideoStudyPayload } from '../../shared/types/study';
import { buildTranscriptExplanationPrompt } from '../../shared/study-prompts';
// onboarding/App.tsx
import { completeOnboarding, skipOnboarding } from '../shared/onboarding/state';
// background/handlers/voice.ts
import { synthesize } from '../../shared/voice/tts';
```

## 3. Candidates
| | C1: `eslint-plugin-boundaries` / `import/no-restricted-paths` | C2: core `no-restricted-imports` overrides (winner) |
|---|---|---|
| Deps | +1 plugin | none (AD-10) |
| Precision | resolves paths | string patterns (`**/background/**`) on import source |
| Risk | config learning curve | pattern must match relative strings → proven by AC-01 test |
Winner C2. Principle: no new dependency for a 4-zone rule.

## 4. Lint contract (`ROVAI/.eslintrc.cjs` `overrides`)
| files | forbidden patterns (`no-restricted-imports` → `patterns.group`) |
|---|---|
| `src/shared/**` | `**/background/**`, `**/content/**`, `**/inline/**`, `**/sidecar/**`, `**/ntp/**`, `**/options/**`, `**/onboarding/**`, `**/overlay/**`, `**/pdf/**`, `**/voice/**`, `**/export/**` |
| `src/background/**` | page + UI groups |
| `src/{content,inline}/**` | `**/background/**` + UI groups |
| `src/{sidecar,ntp,options,onboarding,overlay,pdf,voice,export}/**` | `**/background/**`, `**/content/**`, `**/inline/**` (+ 005's SDK paths kept) |
Caveat for executor: a pattern like `**/voice/**` would also match `../shared/voice/tts`. Use explicit relative-depth-agnostic groups that exclude shared, e.g. `["**/background/*", "!**/shared/**"]` (gitignore negation is supported in `patterns.group`). AC-01 test must cover a shared-subfolder import being ALLOWED.
Severity: error (D-05). `allowTypeImports: false` (R3).

## 5. Moves (no logic change)
| From | To |
|---|---|
| `ROVAI/src/background/onboarding/state.ts` | `ROVAI/src/shared/onboarding/state.ts` (keep `background/onboarding/trigger.ts` importing the new path) |
| `ChapterMarker`, `TranscriptSegment` (`content/transcript.ts:71,151`), `VideoStudyPayload` (transcript), `CourseStudyPayload`, `SectionStudyPayload`, `SectionVideo` (`content/linkedin-study.ts`) | `ROVAI/src/shared/types/study.ts`; content files re-import them |
| `buildTranscriptExplanationPrompt` (`content/transcript.ts`) | `ROVAI/src/shared/study-prompts.ts` (must be pure — verify no DOM use) |
| `ROVAI/src/voice/tts.ts`, pure parts of `ROVAI/src/voice/ipc.ts` (`VOICE_MSG`, `VOICE_OFFSCREEN_TAG`, types, `arrayBufferToHex`) | `ROVAI/src/shared/voice/` (UI's `sendVoiceMessage` may stay in `voice/ipc.ts`) |
| `ROVAI/src/pdf/extract.ts` | `ROVAI/src/shared/pdf/extract.ts` if pure; if it messages the SW, split pure parser to shared |
Tests importing moved paths (`tests/unit/onboarding-state.test.ts:8`, `tests/unit/onboarding-nav.test.tsx:5`, others found by grep) update import paths.

## 6. Threat model
Not security-sensitive (R1/R2); skipped by rule (no R3/R4 AC).

## 7. Budgets
Lint wall-time increase ≤5% (measure `time npm run lint` before/after). Sidecar/onboarding chunk sizes reported (expect drop).

## 8. Constitution
- Art. III.3 — enforced structurally (UI cannot import background).
- Art. IV.1 — moves only, smallest diff.

## 9. YAGNI cuts
No folder restructure, no path aliases, no cycle-detection dependency (run `npx madge --circular` once only if owner allows the download; otherwise skip and note).
