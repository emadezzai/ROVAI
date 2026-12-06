# CONSTITUTION — comet-app (ROVAI)

Status: RATIFIED
Ratified: 2026-11-24 (owner approved as-is)
Amendments: none

## Article I — Security (non-negotiable)

1. No secret in git. Secrets and API keys live in `.env` (for local test scripts) or `chrome.storage` on the user's device; `.env.example` lists variable names only.
2. Content scripts, `externally_connectable` handlers, and IPC message handlers in `ROVAI/src/background/` must validate all inputs at the trust boundary (`zod` / typed schemas).
3. Never ship hardcoded API keys or credentials in extension source or `ROVAI/dist/`.
4. `python3 tools/security_gate.py` must PASS before any push; findings are fixed or allowlisted with a written reason.
5. Production is read-only for agents. Verification writes go to local `chrome.storage` / `fake-indexeddb` / Playwright test browser profiles only.

## Article II — Verification (proof, not claims)

1. Every acceptance criterion is proven by evidence produced with `tools/evidence.py` (no hand-written logs).
2. Any UI change (`sidecar`, `ntp`, `options`, `onboarding`, `overlay`, `inline`, `pdf`) is proven by a real screenshot that was opened and inspected.
3. Any storage/state change is proven by a before/after readback or permanent test assertion.
4. Tests are permanent project tests in the locations `emad-project/TEST-MAP.md` names (`ROVAI/tests/unit/`, `ROVAI/tests/integration/`). Never write throwaway verification scripts.
5. Verification runs against the dev build/watch loop (`ROVAI/scripts/dev.mjs`) and Playwright/Vitest. Packaging (`package-crx.mjs`, `package-zip.mjs`, `release.mjs`) is a release task only.
6. Work is not "done" until `python3 tools/emad.py finish <feature>` prints READY and the owner has seen `04-owner-proof.md`.

## Article III — Architecture (locked choices)

1. Stack: Chrome Manifest V3 extension with React 18.3, TypeScript 5.9, Vite 6.4 (`@crxjs/vite-plugin`), `@anthropic-ai/sdk`, `zod`, Vitest, and Playwright. Adding a framework, database, or paid service needs an ADR and owner approval.
2. All extension messaging crosses typed IPC contracts in `ROVAI/src/shared/ipc/types.ts`.
3. Background service worker owns agent loop, browser tools, and external LLM/MCP calls; UI surfaces (`sidecar`, `ntp`, `options`, `overlay`, `inline`) communicate via IPC.

## Article IV — Quality

1. Smallest complete change (`emad-ponytail`); no placeholders, TODOs, or fake handlers.
2. Bugs are fixed test-first (failing regression test, then fix).
3. CI commands from `PROJECT.md` stay green: `typecheck`, `lint`, `test`, `build`.

## Article V — Communication with the owner

1. The owner may not read code. Every stage ends with plain-English status; every feature ends with `04-owner-proof.md`.
2. Ask the owner only for product decisions and approvals, never for facts the code can answer.
3. Never push, deploy, or touch a live external system without explicit owner approval.

## Learned Rules

<!-- Appended by `python3 tools/memory.py promote` when a lesson repeats. Each line: - L-NN: rule (source) -->
