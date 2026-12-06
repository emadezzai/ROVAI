# Evidence Protocol (`emad-evidence/1`)

Verification evidence is produced by `tools/evidence.py`, never written by hand. The validator rejects any evidence file that is not recorded, with a matching SHA-256, in its folder's `manifest.json`. The finish gate also rejects evidence captured against different source code (STALE).

## Folder layout

`emad-project/<NNN-slug>/verification/<NN>-<ac-slug>/` holds one folder per check. `00-security/` is written by the finish gate.

## Recipes

| Need | Command |
|---|---|
| Static / tests / CLI / API call | `python3 tools/evidence.py run --dir <d> -- "<command>"` (appends to `run.log`; one log may hold V1+V2+V3 runs) |
| Screenshot of a URL | `python3 tools/evidence.py screenshot --dir <d> --url http://localhost:3000/page` then open the PNG and inspect it |
| Playwright test with screenshots | write the test so it saves `page.screenshot({ path: '<d>/screenshot.png' })`, run it via `evidence.py run --dir <d> -- "npx playwright test <spec> --reporter=json > <d>/playwright-report.json"`; new files in `<d>` are recorded automatically |
| Screenshot of the live Electron/Chromium app (dev loop) | `python3 tools/evidence.py screenshot --dir <d> --cdp <port> [--match <window title/url>]` |
| Visible state of the live app | `python3 tools/evidence.py run --dir <d> -- "python3 tools/cdp.py eval 'document.querySelector(\"[data-test=total]\").innerText' --port <port>"` |
| Record changed in the database | `evidence.py snapshot --dir <d> --label before -- "<read-only query>"` → perform the action → `evidence.py snapshot --dir <d> --label after -- "<same query>"` → writes `db-proof.json` (verdict PASS when it changed) |
| Prove a forbidden write did NOT happen | same as above with `--expect unchanged` on the `after` snapshot |
| File produced elsewhere | `python3 tools/evidence.py attach --dir <d> <file>` |
| Check integrity / freshness | `python3 tools/evidence.py verify emad-project/<NNN-slug> [--fresh]` |
| Draft the owner proof | `python3 tools/evidence.py owner-proof emad-project/<NNN-slug>` |

## Read-only snapshot queries by stack

- Supabase / Postgres: `psql "$DATABASE_URL" -At -c "select id, status, updated_at from orders where id = '<id>'"` or `curl -s "$SUPABASE_URL/rest/v1/orders?id=eq.<id>&select=id,status" -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer <test-user-jwt>"`. The REST form also proves RLS works for that user.
- MySQL: `mysql -N -e "select ..." <db>`.
- MongoDB: `mongosh "$MONGO_URL" --quiet --eval 'printjson(db.orders.findOne({_id: ...}))'`.
- Django / Odoo / Rails: run the framework shell with a one-line read (`python manage.py shell -c "..."`, `odoo shell`, `rails runner "..."`).
- Prisma: `npx prisma db execute --stdin <<< "select ..."` is write-capable. Prefer `psql` with a read-only role.
- API-only: `curl -s <GET endpoint>` that returns the record.

Never put a secret value in the command line that ends up in `run.log`. Reference env vars (`"$DATABASE_URL"`) so the log stores the name, not the value.

## What the validator enforces

1. Every evidence path in a `PASS` row exists, is listed in `manifest.json`, and still matches its SHA-256.
2. `db-proof.json` has `verdict: PASS`.
3. UI features (`- UI impact: YES` or detected UI work) have a real PNG/JPEG/WEBP screenshot, a `.log`, a passing Playwright JSON report, and the `## Visual Loop Feedback` section.
4. In projects with a data store, R2+ ACs whose behavior writes data must plan `db-proof.json` evidence (or carry an owner waiver).
5. `tools/emad.py finish` adds the freshness check: evidence must have been captured on the current source tree.

## Honest limits

The manifest stops lazy or mistaken evidence: hand-written logs, edited logs, and screenshots or logs from old code. It does not stop a deliberately malicious agent that recomputes hashes. That is why the owner proof and the human push gate remain mandatory.
