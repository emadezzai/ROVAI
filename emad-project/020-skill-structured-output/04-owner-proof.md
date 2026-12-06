# 020 skill-structured-output — Owner Proof

Status: READY

## What you asked for
Let skills define structured table or JSON output schemas, enforce validation with automatic 2-try error repair, render rich tables in Sidecar with missing-cell highlights, RFC 4180 CSV export, and one-click downstream skill chaining.

## What changed
- Added `shared/skills/output.ts` (`OutputDefSchema`, `toJsonSchema`, `validateOutput` capped at 2,000 rows, `toCsv` with UTF-8 BOM, CRLF, and `'` prefix against `=`, `+`, `-`, `@` CSV formula injection, `chainTargets`, `serializeChainRows` capped at 64 KB) and duplicate/invalid column save guards in `registry.ts`.
- Exposed schema-bound `skill_output` tool only for structured skills in `runtime.ts` / `ask.ts`, wired `executor.ts` dispatch with a 2-attempt `isError` retry repair loop and mismatch banner fallback (`MSG.SKILL_OUTPUT`), and validated workflow `extract` outputs against skill schemas.
- Built Sidecar `SkillTable.tsx` (`tabular-nums` numbers, missing-cell badge, 50-row paging with Show all, Copy/Download CSV, `⌘C` TSV copy, and `"Send to skill…"` menu) and Options `SkillOutput.tsx` schema builder.

## See it yourself
- Sidecar Table Result (`emad-project/020-skill-structured-output/verification/01-ac01-table/screenshot.png`): shows `name*`, right-aligned `price*`, `category`, Arabic row text, Copy CSV, Download, and `Send to skill…` toolbar.
- Sidecar Mismatch Banner (`emad-project/020-skill-structured-output/verification/03-ac03-mismatch/screenshot.png`): shows error details and plain answer fallback after 2 invalid `skill_output` attempts without rendering a broken table.
- Options Output Builder (`emad-project/020-skill-structured-output/verification/06-ac06-columns/screenshot.png`): displays Plain text / Table / JSON object toggle, column definitions, and JSON Schema preview.

## The proof
- Static & build: `npm run typecheck`, `npm run lint` (0 errors, 171 warnings), and `npm run build` exited 0.
- Unit & component tests: 8 Vitest suites (35 tests) passed (`skills-output.test.ts`, `skill-table.test.tsx`, `skills-settings.test.tsx`, `skills-catalog.test.ts`, `chat-tool-loop.test.ts`, `agent-loop-formal.test.ts`, `router.test.ts`, `skills-workflow-runner.test.ts`).
- Real Chromium MV3 E2E (`ROVAI/tests/integration/skills-output.test.ts` on `ecommerce.html` with `fake-llm.ts`): passed in 6.5s including real browser CSV download byte verification (BOM, CRLF, Arabic, `'` formula neutralization), disabled vs enabled downstream chain targets, and 2x mismatch repair.
- Evidence integrity: all 6 verification folders (`01-ac01-table`..`06-ac06-columns`) signed via `tools/evidence.py`.

## How to check it yourself
1. Open Options `#skills`, switch Structured output to `Table`, add typed columns (`name`, `price`, `category`), and click Save.
2. Run the skill in Sidecar on a product page to inspect the table, export CSV, or chain results via `Send to skill…`.
3. Run `cd ROVAI && npx playwright test tests/integration/skills-output.test.ts --reporter=list`.

## Security
- CSV exporter prefixes any cell beginning with `=`, `+`, `-`, or `@` with `'` before RFC 4180 quoting so downloaded spreadsheets cannot trigger formula injection in Excel.
- `MSG.SKILL_OUTPUT` is restricted to background senders (excluded from `CONTENT_ALLOWLIST`), stored tables are capped at 2,000 rows, and chained payloads are bounded at 64 KB.

## Not verified / risks
- Live spreadsheet import into desktop Excel/Calc is outside headless Chromium and covered via RFC 4180 + BOM + prefix byte assertions on downloaded file bytes.
