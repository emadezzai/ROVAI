# 012 lint-ci-baseline — Architecture & Contracts

Status: CONFIRMED · Inherits: spine AD-07, AD-09, AD-10, AD-12 · Independent (recommended after 008 so new lint rules are included)

## 1. Topology
```mermaid
flowchart LR
  E[push main / pull_request] --> W[.github/workflows/ci.yml]
  W --> J1[job rovai: ubuntu-latest, node 20, working-directory ROVAI]
  J1 --> A[npm ci] --> B[npm run typecheck] --> C[npm run lint] --> D[npm run build] --> T[npm run test:unit]
  W --> J2[job security: python3 tools/security_gate.py]
  DB[.github/dependabot.yml] --> PR[weekly grouped npm PR in /ROVAI]
```
Build runs before unit tests because `ROVAI/tests/unit/build.test.ts` and bundle checks read `dist/`.

## 2. Caller usage sketch
Developer: `git push` → PR shows checks `rovai` and `security`. Local mirror: `cd ROVAI && npm ci && npm run typecheck && npm run lint && npm run build && npm run test:unit`.

## 3. Candidates
| | C1: reuse `ROVAI/scripts/test-ci.mjs` | C2: explicit steps in YAML (winner) |
|---|---|---|
| Fit | runs Playwright + `test:llm` (needs headed Chrome + real key) → red in CI | only deterministic steps |
| Readability | failure step hidden inside script | each step is its own GitHub check line |
Winner C2. Keep `test-ci.mjs` for local full runs (unchanged).

## 4. Contracts
`.github/workflows/ci.yml` (repo root):
```yaml
name: ci
on: { push: { branches: [main] }, pull_request: {} }
permissions: { contents: read }
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }
jobs:
  rovai:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: ROVAI } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm, cache-dependency-path: ROVAI/package-lock.json }
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm run build
      - run: npm run test:unit
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.12' }
      - run: python3 tools/security_gate.py
```
Executor checks: `tools/security_gate.py` behavior when `gitleaks` is absent (`tools/security_gate.py:236-261`) — if it FAILs without gitleaks, add `gitleaks/gitleaks-action@v2` step or install the binary; do not weaken the gate.
`.github/dependabot.yml`: `version: 2`, `updates: [{package-ecosystem: npm, directory: /ROVAI, schedule: {interval: weekly}, groups: {minor-patch: {update-types: [minor, patch]}}}, {package-ecosystem: github-actions, directory: /, schedule: {interval: monthly}}]`.
Lint split (`ROVAI/.eslintrc.cjs`): root rule `no-explicit-any: error`; override `files: ['tests/**']` → `warn`. `ROVAI/package.json` lint script stays `eslint src/ tests/ --max-warnings <N>` where N = current tests-only count (173 at plan time; recount after 004–008) — ceiling only decreases (AD-09).
`.env.example` (`ROVAI/.env.example`): keep existing 5 names; add `ANTHROPIC_API_KEY` (used as test fallback). Remove `MINIMAX_BASE_URL`/`MINIMAX_MODEL` only if grep proves unused (they are not read via `process.env` today — document as "used by scripts/test-llm.mjs" if so, else delete). Workflow-kit vars (`EMAD_*`, `PYTHON`, …) belong to `tools/`, documented in `tools/` README, not in ROVAI `.env.example`.

## 5. `any` cleanup (src, 74 at plan time)
Top files: `ROVAI/src/shared/llm/stream.ts` (8), `ROVAI/src/background/capture/page-structure.ts` (6), `ROVAI/src/background/tools/browser-act.ts` (6), `ROVAI/src/background/tools/registry.ts` (4), `ROVAI/src/content/actions/click.ts` (4); `sidecar/lib/pageTranslate.ts` is deleted by 005. Replace with SDK types (`Anthropic.MessageStreamEvent`, `Anthropic.ToolUseBlock`), `unknown` + narrowing, or precise interfaces. No `// eslint-disable` additions.

## 6. Threat model
CI token scope `contents: read`; no secrets in workflow; PRs from forks get no secrets (default). Not R3.

## 7. Budgets
CI wall-time ≤6 min (npm cache). Free minutes.

## 8. Constitution
- Art. IV.3 — CI runs `typecheck`, `lint`, `test`, `build`.
- Art. I.4 — security gate in CI in addition to pre-push.
- Art. V.3 — workflow only runs after owner-approved push.

## 9. YAGNI cuts
No Playwright in CI, no coverage upload, no matrix builds, no Sentry.
