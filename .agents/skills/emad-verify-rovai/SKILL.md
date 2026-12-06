---
name: emad-verify-rovai
description: "Project-local verification skill for ROVAI (comet-app). Drives TypeScript typecheck, ESLint, Vitest unit/component tests, Vite MV3 build, and Playwright extension integration tests."
---

# Emad Verify ROVAI (`emad-verify-rovai`)

Project-local verification driver for `ROVAI` (Chrome Manifest V3 AI browsing assistant extension), maintained automatically by `emad-verification`.

## 1. Doctor (Pre-Flight Check)

Verify Node.js (>=20), `ROVAI/node_modules`, and `ROVAI/dist/manifest.json` buildability:

```bash
node -v
test -d ROVAI/node_modules
test -f ROVAI/src/manifest.json
```

## 2. Launch & Readiness (Live Dev Loop)

Start Vite watch build in development mode (`ROVAI/scripts/dev.mjs`):

```bash
cd ROVAI && npm run dev
```

Readiness signal: `[ROVAI/dev] watching for changes…` and `ROVAI/dist/manifest.json` present.

## 3. Drive (Verification Cycle)

Capture every command with `python3 tools/evidence.py run --dir emad-project/<NNN-slug>/verification/<NN>-<ac-slug> -- "<command>"`:

1. **V1 — Static Checks (Typecheck, Lint, Build):**
   ```bash
   cd ROVAI && npm run typecheck
   cd ROVAI && npm run lint
   cd ROVAI && npm run build
   ```
2. **V2 — Unit & Component Tests (Vitest):**
   ```bash
   cd ROVAI && npm test
   ```
3. **V3 — Integration / E2E Tests (Playwright Extension):**
   ```bash
   cd ROVAI && npm run test:integration
   ```

## 4. Record-Proof Recipes

- **UI Surfaces (`sidecar`, `ntp`, `options`, `onboarding`, `overlay`, `inline`, `pdf`):** Run Playwright tests or `evidence.py attach` screenshots from `ROVAI/tests/integration/` into `verification/<NN>-<ac-slug>/screenshot.png` and `playwright-report.json`.
- **Persistence (`chrome.storage` / `IndexedDB`):** Verify state transitions via `ROVAI/tests/unit/` (`fake-indexeddb` / mocked `chrome.storage`) or Playwright extension storage readback.
- **Environment Policy:** `development` only; `Production writes: BLOCKED`.
- **Fake LLM (Deterministic E2E):** Use `startFakeLLM()`, `setExtensionStorage(sw, area, obj)`, and `dumpExtensionStorage(sw)` from `ROVAI/tests/integration/fake-llm.ts`. Seed `llm.baseUrl` + `llm.apiKey` in `chrome.storage.local` via `sw.evaluate` to test real SSE streaming and tool calls without external API calls.
- **Fake MCP (Deterministic MCP E2E):** Use `startFakeMcp(initialTools?)` from `ROVAI/tests/integration/fake-mcp.ts` (`{ port, url, setTools, calls, stop }`) to run Streamable-HTTP MCP servers with live tool call capture and dynamic `setTools()` schema drift in Chromium tests.
- **Workflow & Recorder E2E (Feature 015):** Use `ROVAI/tests/fixtures/pages/invoices.html` and `form.html` served locally; drive `skills-workflow.test.ts` for step order, approval gates, drift recovery, Stop cancellation, and recorder password/cc privacy (`recorder-privacy.test.ts` for V5 500-form property + broken variant).
- **Content-Sender Probe (IPC Trust):** Use `sw.evaluate(() => chrome.scripting.executeScript({ target: { tabId }, world: 'ISOLATED', func: ... }))` on a fixture tab to verify privileged IPC messages from content scripts are rejected with `{ ok: false, code: 'forbidden' }`.
- **CI Mirror (Local):** `cd ROVAI && npm ci && npm run typecheck && npm run lint && npm run build && npm run test:unit` (matches `.github/workflows/ci.yml`).

## 5. Feature Verification Map

| Feature / Subsystem | Verification Command | Expected State Readback |
|---|---|---|
| TypeScript Types | `cd ROVAI && npm run typecheck` | Exit 0, zero type errors |
| ESLint | `cd ROVAI && npm run lint` | Exit 0 within warning budget |
| Unit & Component Suite | `cd ROVAI && npm test` | Vitest suite passes (exit 0) |
| Provider catalog is current | `cd ROVAI && node scripts/gen-provider-catalog.mjs --check` | Exit 0; exit 1 prints `STALE: <file>` — rerun the script without `--check` and commit the output |
| Provider coverage vs npm | `cd ROVAI && npx vitest run tests/unit/provider-catalog.test.ts` | Every `@ai-sdk/*` model provider is in the catalog or excluded with a reason (refresh `tests/fixtures/ai-sdk-npm-snapshot.json` after upgrading `ai`) |
| MV3 Extension Bundle | `cd ROVAI && npm run build` | `ROVAI/dist/manifest.json` emitted (exit 0) |
| Browser Integration Suite | `cd ROVAI && npm run test:integration` | Playwright extension specs pass (exit 0) |
| Skills Platform Unit & E2E (014–023) | `cd ROVAI && npx vitest run tests/unit/skills*.test.* tests/unit/skill-*.test.* && npx playwright test tests/integration/skills-*.test.ts` | Exit 0; catalog, scoping, UI states, and live extension flows pass |

## 6. Provider work (feature 013)
- After touching `src/shared/providers/` or provider dependencies: regenerate (`node scripts/gen-provider-catalog.mjs`, ~45 s), then `npm run build` — a provider that pulls Node-only modules breaks the service-worker bundle (use its browser/edge entry via `entries` in `providers.allowlist.json`).
- Report the service-worker bundle size (`dist/assets/sw.ts-*.js`) in `03-execution-log.md`; baseline before 013 was 652 kB.
- Live check without real keys: `npx playwright test tests/integration/providers-switch.test.ts` (fake Anthropic-wire and OpenAI-wire servers).
