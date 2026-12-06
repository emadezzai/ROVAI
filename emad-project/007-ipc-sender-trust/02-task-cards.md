# 007 ipc-sender-trust — Task Cards

Read first: spine, `02-architecture.md` §0. Requires 004 (and 005 for `llm` category). `python3 tools/emad.py enter action 007-ipc-sender-trust`.

- [x] T-01 `trust.ts` pure gate (foundation); depends on: none; references: D-01, D-02, D-03, AC-01, AC-03.
  - Implementation: new `ROVAI/src/shared/ipc/trust.ts` per arch §4. Build allowlist by grepping `chrome.runtime.sendMessage` under `ROVAI/src/content/**` (multi-line calls included); add `STUDY_SECTION` to `MSG` + `chat` category in `ROVAI/src/shared/ipc/types.ts`.
  - Test (first, red): create `ROVAI/tests/unit/ipc-trust.test.ts` — classify (extension page, iframe extension page with tab, content script, foreign extension id), allow/deny matrix over every type in `MSG_CATEGORIES`, zod failures.
  - Verify: V4 (unit + interrogate). Evidence: `verification/01-ac01-forbidden/`, `verification/03-ac03-payload/`.

- [x] T-02 Wire gate into SW + ports + sidecar-tab fix; depends on: T-01; references: D-05, AC-01, AC-04.
  - Implementation: `ROVAI/src/background/sw.ts:44-51` call `gateMessage`; remove blanket `setSidecar`; `ROVAI/src/background/ports.ts:10` disconnect non-extension ports; `ROVAI/src/background/ipc-router.ts:60` keep debug log (no payload).
  - Test: update `ROVAI/tests/unit/router.test.ts`; update `ROVAI/tests/unit/state.test.ts` or create `ROVAI/tests/unit/sw-sender.test.ts` for AC-04 (mock `chrome.runtime.onMessage` listener capture).
  - Verify: V3. Evidence: `verification/04-ac04-sidecar-tab/` (`evidence.py snapshot` of state dump).

- [x] T-03 Remove payload apiKey; depends on: 004; references: D-04, AC-05.
  - Implementation: `ROVAI/src/background/handlers/agent.ts:50,112,147` drop `apiKey` from payload; use `getLLMConfig()`.
  - Test: update `ROVAI/tests/unit/agent-orchestration.test.ts` (or create `agent-handler-key.test.ts`) asserting stored key wins.
  - Verify: V4. Evidence: `verification/05-ac05-no-key-injection/`.

- [x] T-04 Gesture + sidecar guards; depends on: T-01; references: D-02, AC-02.
  - Implementation: `isTrusted` early-return in click handlers that send `CONTEXT_ASK`/`STUDY_*` in `ROVAI/src/content/transcript.ts` (~`:300-345`, `:670-695`) and `ROVAI/src/content/linkedin-study.ts` (~`:250-320`, `:540-610`); sidecar `runtimeListener` (`ROVAI/src/sidecar/App.tsx:892-1034`) takes `(msg, sender)` and ignores stream-event types when `sender.tab != null`.
  - Test: create e2e `ROVAI/tests/integration/ipc-trust.test.ts` (synthetic click sends nothing; real `page.click()` — Playwright clicks are trusted — still works); rerun listed existing e2e.
  - Verify: V3. Evidence: `verification/02-ac02-flows/`.

- [x] T-05 Manifest surface; depends on: none; references: D-06, D-07, AC-06.
  - Implementation: `ROVAI/src/manifest.json` delete `externally_connectable`; minimize `web_accessible_resources` (grep `chrome.runtime.getURL('src/` in `ROVAI/src/content/**` to decide which paths pages need).
  - Test: update `ROVAI/tests/unit/manifest.test.ts` (no externally_connectable; WAR excludes sidecar); run `tests/integration/overlay-show.test.ts`, `inline-show.test.ts`.
  - Verify: V3. Evidence: `verification/06-ac06-manifest/`. Add content-sender probe recipe to `.agents/skills/emad-verify-rovai/SKILL.md`.

- [x] T-06 Quality gate & pre-push; depends on: T-01..T-05; references: all ACs.
  - Implementation: full emad-03-action chain incl. emad-interrogate on AC-01/03/05 and `tools/security_gate.py`; `tools/emad.py finish 007-ipc-sender-trust` READY; `04-owner-proof.md`. No push without "Okay, push".
