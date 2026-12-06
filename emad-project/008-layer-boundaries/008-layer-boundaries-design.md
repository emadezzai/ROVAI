# 008 layer-boundaries — feature design

- Feature ID: 008 · Phase 1 · Status: CONFIRMED · Date: 2026-11-24
- Upstream: 004 (removes `shared/llm/storage.ts` → `key-manager`, `ApiKey.tsx` → `key-manager`), 005 (SDK ban)
- Amendment 2026-11-24 (planning): rule scoped to runtime contexts (D-01 rev, D-06); found 16 violations, not 5
- UI impact: YES (onboarding import path only; no visual change)
- Reverse required: NO

## 1. Current Baseline (verified; full scan 2026-11-24 during planning, supersedes the 5-row list)
Runtime contexts: **background** (`background/`), **page** (content scripts: `content/`, `inline/` — `content/content.ts:9` bundles inline), **extension-page UI** (`sidecar`, `ntp`, `options`, `onboarding`, `overlay`, `pdf`, `voice`, `export`), **shared**.

| Violation | File:line | Fix |
|---|---|---|
| shared → background | `ROVAI/src/shared/llm/storage.ts:4` | 004 |
| shared → page | `ROVAI/src/shared/yt-chapters.ts:6` | move transcript types to shared (D-04) |
| UI → background | `ROVAI/src/onboarding/App.tsx:12`, `ROVAI/src/onboarding/steps/Done.tsx:2`, `ROVAI/src/options/sections/General.tsx:74` (dynamic import) | move onboarding state to shared (D-03) |
| UI → background | `ROVAI/src/onboarding/steps/ApiKey.tsx:2` | 004 |
| background → UI | `ROVAI/src/background/handlers/voice.ts:5-6` (`voice/ipc`, `voice/tts`), `ROVAI/src/background/tools/get-url-content.ts:3` (`pdf/extract`) | move pure libs to `shared/voice/`, `shared/pdf/` (D-06) |
| UI → page | `ROVAI/src/sidecar/App.tsx:26,29`, `ROVAI/src/sidecar/hooks/useCourseStudy.ts:2`, `useSectionStudy.ts:2`, `useVideoStudy.ts:9-11` | move study payload types + `buildTranscriptExplanationPrompt` to shared (D-04) |
| UI ↔ UI (allowed, same context) | e.g. `ntp/components/SearchBox.tsx:3-4`, `options/App.tsx:18`, `export/print.ts:13` | none (D-01) |
| page ↔ page (allowed) | `inline/inline.ts:7-8`, `inline/ipc.ts:4` | none |
- Lint config: `ROVAI/.eslintrc.cjs:19-23` has no import rules.

## 2. Scope
In: 5 fixes, lint rule, cycle scan once. Out: restructuring folders, path aliases.

## 3. Target shape
```mermaid
flowchart BT
  shared[shared/ — types, ipc, storage, utils]
  bg[background] --> shared
  ct[page context: content · inline] --> shared
  ui[UI context: sidecar · ntp · options · onboarding · overlay · pdf · voice · export] --> shared
  ui -. IPC only .-> bg
  ct -. IPC only .-> bg
```

## 4. States
No runtime UI change. Onboarding steps render identically (verify via screenshot of Done step).

## 5. Rules
- R1: `src/shared/**` imports only `shared` (D-01, D-05).
- R2: page + UI contexts never import `background`; UI never imports page context; page never imports UI; background never imports UI or page (D-01 rev).
- R2b: imports inside one context are allowed (e.g. `ntp` → `sidecar/lib`).
- R3: Type-only imports follow the same rule (no `import type` exemption).

## 6. Acceptance Criteria
AC-01: Rule bites — Given a planted `import … from '../background/state'` in `src/shared/`, When `npm run lint` runs, Then it exits non-zero with `no-restricted-imports`. [R1 · V2]
AC-02: Zero violations — Given the repo after fixes, When lint runs, Then no `no-restricted-imports` errors. [R1 · V2]
AC-03: Onboarding unchanged — Given a fresh profile, When user completes onboarding, Then `onboarding.completed` is set in `chrome.storage.local` and the Done screen renders. [R2 · V3 · screenshot + readback]
AC-04: Build still splits — Given `npm run build`, When chunks are listed, Then the onboarding chunk no longer contains `background/` modules. [R1 · V2]

## 7. Non-functional
- Lint time increase ≤5%. UI bundle size should drop (measure in plan).

## 8. Owner Summary
Housekeeping that prevents future breakage: each screen of the extension only uses shared building blocks, and a check blocks anyone (human or AI) from crossing the lines again. Onboarding looks and works the same. Proof: lint output + onboarding screenshot.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-01, D-02, D-05 | §5 | AC-01, AC-02 | R1 | V2 |
| D-03 | §3 | AC-03 | R2 | V3 |
| D-04 | §3 | AC-02 | R1 | V2 |
| D-01 | §3 | AC-04 | R1 | V2 |
