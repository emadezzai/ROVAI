# Browser protocol
Use existing Playwright dependency/config if present; discover package scripts before executing. If missing and addition is warranted, request/perform installation according to project instructions and environment.

## Environment gate (before any record)

Re-confirm the environment decision recorded in `01-interview-decisions.md`, or ask the user if none exists: is this development, staging or production?

| Environment | Policy |
|---|---|
| Development | Full real-record testing: login, create records, run the complete cycle, verify persistence, then clean up |
| Staging | Same, but cleanup is mandatory: delete every test record afterwards and document in the report exactly what was created and deleted; if deletion is impossible, record it as an issue |
| Production | WRITE-BLOCKED. No records, no submits, no state changes. Read/navigate paths and screenshots of existing states only; report the gate as BLOCKED with that reason |
| Unknown | Ask the user; do not assume |

## Test user

Use ONE dedicated reusable test account — e.g. the project's fixture user, or a single `test`/`emad-test` user created once in the database with least-needed permissions — and reuse it across sessions instead of creating a new account every run. Never invent or elevate a real user/admin account. If no credentials can be obtained or created, ask the user.

## Real records, not just screenshots

A passing journey means data actually flowed: fill a real form, submit, confirm the record exists after reload or via API/DB read, and drive the feature's full cycle (e.g. in Odoo: login → open the model → create/fill the record → trigger the action → verify the state transition persisted). A screenshot of a rendered field alone is not evidence the feature works.

## Execution order

Prefer the fastest real browser; do not stop at the first failure:

1. **Playwright headless** (preferred — fastest): Node API script (`import { chromium } from 'playwright'`, `chromium.launch()` headless) or CLI (`npx playwright test`, `npx playwright screenshot`). Use the project's own playwright dependency; if absent, install per project rules or `npx playwright install chromium`.
2. **Browser/MCP tools** (headed or remote, e.g. a Playwright MCP server or IDE browser preview) when headless is unavailable or the flow needs a visible/remote browser.
3. Only if none can run, mark BLOCKED with the exact missing prerequisite and provide manual reproduction steps; no fabricated screenshots or PASS.

Prefer stable role/label locators, test data cleanup, `expect` on visible UI and server effect, screenshots on failure plus accepted states. Do not claim that an HTML screenshot proves API persistence: verify reload or server response. Test at least desktop and narrow viewport if design is responsive. When browser execution is unavailable, mark BLOCKED with exact reason and provide manual reproduction; no fabricated screenshots or PASS.
