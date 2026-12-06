# Multi-Language & Framework Stack Profiles

Used by `emad-setup` (to detect and record the project's active stack profile in `emad-project/PROJECT.md`), `emad-02-plan` (to enforce stack-appropriate architecture and database migration contracts), `emad-03-action` / `emad-clean-code-guard` (to prevent framework-specific footguns), and `emad-verification` (to configure `.agents/skills/emad-verify-<app>/SKILL.md`).

---

## 1. Stack Detection Matrix

Detection is code, not judgment: `python3 tools/project_scan.py` fingerprints 80+ components (frameworks, databases, edge servers, hosting, auth, payments, queues, observability, test tools) and writes `emad-project/STACK.json` (`components`, `surfaces`, `ui_surface`, `stack_profiles`, `env`, `health`). Every stage reads `STACK.json`; never re-guess the stack from memory. The table below lists the profiles that carry guardrails. A project usually has several (for example `nextjs-react` + `supabase` + `nginx-edge` + `docker-compose`).

| Stack Profile ID | Detection Signals | Primary Verification Driver |
|---|---|---|
| `nextjs-react` | `next.config.*`, `package.json` with `next` / `react` | `tsc --noEmit` + `eslint`/`biome` + `vitest`/`jest` + Playwright `emad-live-testing` |
| `typescript-node` | `tsconfig.json`, `package.json` (`fastify`, `express`, `nestjs`, `hono`, CLI) | `tsc --noEmit` + test runner + CLI/HTTP real-surface invocation |
| `python-web-api` | `pyproject.toml` / `requirements.txt` (`fastapi`, `django`, `flask`, `sqlalchemy`, `pydantic`) | `ruff` + `mypy`/`pyright` + `pytest` + live ASGI/WSGI or DB readback |
| `odoo-erp` | `__manifest__.py`, `odoo.conf`, `docker-compose.yml` with Odoo + Postgres | `odoo -u <mod> --stop-after-init` + `--test-enable` + ORM cycle + Playwright UI |
| `go-service` | `go.mod`, `cmd/`, `internal/` | `go vet ./...` + `go test -race ./...` + live binary/HTTP check |
| `rust-service` | `Cargo.toml`, `src/main.rs` or `src/lib.rs` | `cargo clippy -- -D warnings` + `cargo test` + binary/API check |
| `php-laravel` | `composer.json` (`laravel/framework`), `artisan` | `php artisan test` + `phpstan`/`pint` + HTTP/Browser check |
| `relational-db` | `migrations/`, `alembic/`, `prisma/`, `drizzle/`, `sql/` | Up migration + Down/Rollback test + Idempotency & Index check |
| `supabase` | `supabase/config.toml`, `supabase/migrations/`, `@supabase/supabase-js` | `supabase db reset` locally + `security_gate.py` RLS scan + REST read as a real test user + `evidence.py snapshot` |
| `firebase` | `firebase.json`, `firestore.rules`, `firebase` dep | Emulator suite + rules unit tests (`@firebase/rules-unit-testing`) |
| `nginx-edge` | `nginx.conf`, `conf.d/*.conf`, nginx/caddy image in compose | `nginx -t` + `security_gate.py` header/TLS scan + `curl -sI` header readback |
| `docker-compose` | `Dockerfile`, `docker-compose*.yml`, `compose*.yml` | `docker compose config` + `docker compose up -d` + health checks + `docker compose ps` readback |
| `redis-queue` | `redis`/`ioredis`/`bullmq`/`celery`/`rq` deps | Enqueue → worker processes → state readback; retry/poison-message test |
| `vue-nuxt` | `nuxt.config.*`, `vue` dep | `nuxi typecheck` + `vitest` + Playwright `emad-live-testing` |
| `mobile` | `expo`, `react-native`, `pubspec.yaml`, Xcode/Gradle projects | Typecheck + unit tests + simulator/emulator screenshot (`xcrun simctl io booted screenshot`, `adb exec-out screencap -p`) |
| `electron` | `electron` dep, `electron.vite.config.*`, `@electron-forge/cli` | `devloop.py start` (dev mode, HMR) + `evidence.py screenshot --cdp` + `cdp.py eval` readback + project Playwright `_electron` suite; never package to verify |
| `payments` | `stripe`, `@paddle/*`, `@lemonsqueezy/*` | Test-mode keys only + webhook signature test + idempotent fulfilment readback |

---

## 2. Framework-Specific Engineering Guardrails

### A. `nextjs-react` (Next.js App Router, React 18/19 & Vercel Performance)
- **Server Components First:** Default to React Server Components (RSC); add `'use client'` only at the leaf interactive boundary (hooks, browser APIs, event listeners).
- **Eliminate Waterfalls (CRITICAL):** Never chain independent `await` calls sequentially in Server Components, Server Actions, or Route Handlers — use `Promise.all()` or parallel `<Suspense>` boundaries.
- **Bundle Discipline (CRITICAL):** Avoid barrel file imports (`index.ts` re-exporting everything); use `next/dynamic` for heavy client-only widgets.
- **RSC Boundary Serialization:** Pass minimal, serializable props across Server -> Client boundaries; authenticate every Server Action exactly like a public API route.
- **Render Hygiene:** Never define a component inside another component body; derive state during render instead of `useEffect`; use `startTransition` for non-urgent UI updates.

### B. `typescript-node` (Advanced TypeScript & Node/Bun)
- **Strict Type Safety:** Prefer `unknown` over `any`; use discriminated unions for state machines and results; validate all external inputs (HTTP bodies, env vars, queue payloads, CLI args) at the trust boundary with a schema parser.
- **Type-Level Invariants:** Use generics, `readonly` modifiers, `as const`, and template literal types to make illegal states unrepresentable at compile time.

### C. `python-web-api` (FastAPI, Django, Asyncio, SQLAlchemy/ORM)
- **Async Event Loop Safety:** Never call blocking synchronous I/O (`requests`, `time.sleep`, sync DB drivers, heavy CPU loops) inside `async def` endpoints without offloading to a threadpool/worker.
- **ORM N+1 Prevention:** Always eager-load relationships required by serializers/views (`selectinload` / `joinedload` in SQLAlchemy; `select_related` / `prefetch_related` in Django).
- **Pydantic & Type Discipline:** Use Pydantic v2 (`model_validate`, `ConfigDict`) at API boundaries; never use mutable default arguments (`def f(items=[])`).

### D. `odoo-erp` (Odoo 16/17/18 Custom Modules)
- **Model & Security Completeness:** Every new `models.Model` must have explicit ACL entries in `security/ir.model.access.csv` and multi-company/record rules (`ir.rule`) where tenant isolation applies.
- **Batched ORM Operations:** Iterate over `self` in `@api.depends` and `@api.constrains` methods using batched `search`/`read_group` rather than per-record SQL queries inside loops.
- **XML View & Upgrade Integrity:** Verify every `xpath` expression against the target parent view by running `odoo -c <conf> -d <db> -u <module> --stop-after-init`.
- **Transactional Verification:** Test workflows with `TransactionCase` / `HttpCase` (`--test-enable --test-tags=/<module>`), run an ORM operational cycle check, and capture Playwright screenshots for modified views.

### E. `go-service` & `rust-service` (Systems & Concurrent Services)
- **Go:** Propagate `context.Context` as the first parameter on all I/O and RPC paths; wrap errors with `fmt.Errorf("...: %w", err)`; ensure every spawned goroutine has a deterministic exit path and verify with `go test -race`.
- **Rust:** Return `Result<T, E>` with typed domain errors (`thiserror`); never use `.unwrap()` or `.expect()` on user/network input in production paths; keep lock guards narrow and never hold a non-async mutex across `.await`.

### F. `relational-db` (Database Schema Evolution & Migration Safety)
- **Expand-and-Contract Migrations:** Never rename or drop a live column/table in a single destructive deployment when zero-downtime compatibility is required; add nullable/defaulted columns first, backfill, migrate callers, then contract.
- **Reversibility & Idempotency:** Every migration must have a verified rollback/down path (or documented forward-fix for irreversible drops) and mutating endpoints/jobs must enforce idempotency keys or uniqueness constraints.
- **Index Discipline:** Every foreign key and high-cardinality `WHERE` / `JOIN` / `ORDER BY` column introduced in a feature must be backed by an appropriate index.


### G. `supabase` (Postgres + Auth + Storage + RLS)
- **RLS is the security boundary.** Every table in an exposed schema (`public`) runs `enable row level security` in the same migration that creates it. Policies are scoped (`using (auth.uid() = user_id)`). `using (true)` is allowed only for deliberately public `select` and needs an ADR. `security_gate.py` blocks missing RLS and `true` write policies.
- **Keys:** the `anon`/publishable key may reach the browser. The `service_role`/secret key bypasses RLS and lives only in server code (route handlers, server actions, edge functions, workers). Never prefix it with `NEXT_PUBLIC_`/`VITE_`/`EXPO_PUBLIC_`.
- **Server-side auth:** on the server use `@supabase/ssr` with cookies, and validate the user with `getUser()` (not a trusted cookie-only `getSession()`) before authorizing writes.
- **Migrations only:** schema changes go through `supabase/migrations/*.sql` (`supabase migration new`), are tested with `supabase db reset`, and are pushed by CI or a human, never edited in the dashboard on production.
- **Storage:** buckets are private by default, with storage policies mirroring table RLS. Signed URLs for private files.
- **Verification:** prove RLS by reading as two different test users (one must be denied: `evidence.py snapshot --expect unchanged` or an empty result), and prove writes with a before/after snapshot.

### H. `nginx-edge` (Nginx / Caddy / reverse proxy)
- `nginx -t` passes before reload. `server_tokens off`. TLS `ssl_protocols TLSv1.2 TLSv1.3` only.
- Security headers with `always`: `Strict-Transport-Security`, `X-Content-Type-Options nosniff`, `Content-Security-Policy` (or `frame-ancestors`), `Referrer-Policy`.
- Forward `X-Forwarded-For`/`X-Forwarded-Proto`/`Host`, and make the app trust only the proxy. Set `client_max_body_size` explicitly. Add `limit_req` on login and write endpoints.
- No `autoindex on`, no wildcard CORS with credentials. Verify with `curl -sI https://<host>` header readback.

### I. `docker-compose` (Containers)
- Pin image tags (no `latest`). Run as a non-root user. Use multi-stage builds. `.dockerignore` excludes `.env`, `.git` and `node_modules`.
- Secrets come from the environment or `secrets:`, never `ENV` lines in the Dockerfile. Every service has a `healthcheck`, and DB data uses named volumes.
- Verification: `docker compose config` (valid) → `up -d` → wait for healthy → drive the surface → `docker compose down` only for what you started.

### J. `redis-queue` (Cache, sessions, background jobs)
- Jobs are idempotent (job id = business key), have bounded retries with backoff, and go to a dead-letter queue on repeated failure. Cache keys carry a version prefix and TTL.
- Never store the only copy of business data in Redis. Verify by enqueue → process → read the resulting DB state.

### K. `payments` (Stripe / Paddle / Lemon Squeezy)
- Test-mode keys in development. Webhooks verify the signature and are idempotent (store processed event ids). Fulfilment happens on the webhook, not on the client redirect. Amounts are computed server-side.

### L. `mobile` (Expo / React Native / Flutter / native)
- Secrets never ship in the app bundle. All authorization lives on the server/RLS. Prove UI with simulator/emulator screenshots attached through `evidence.py attach`.

### M. `electron` (Desktop apps: live dev loop, never rebuild to verify)
- **Dev loop:** `tools/devloop.py` runs the project's dev script (`electron-vite dev`, `electron-forge start`, or `electronmon .`). The renderer hot-reloads. Main/preload changes are rebuilt and restarted by `electron-vite dev --watch`, or by `python3 tools/devloop.py restart`. Packaging (`electron-builder`, DMG/EXE/AppImage), copying `.app` bundles, and `electron-vite preview` are release tasks, never verification steps.
- **Inspect the live window:** the main entry enables CDP in development only: `if (!app.isPackaged && process.env.EMAD_CDP_PORT) app.commandLine.appendSwitch('remote-debugging-port', process.env.EMAD_CDP_PORT)`. Screenshots use `evidence.py screenshot --cdp <port>`; state uses `cdp.py eval`. The switch is inert in packaged builds.
- **Process boundaries:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` where possible. The preload exposes a minimal typed API via `contextBridge`. Every `ipcMain.handle` validates its input (it is a trust boundary). There is no `remote` module, no `shell.openExternal` on unvalidated URLs, and navigation/new-window handlers are locked down.
- **Native modules:** rebuild only when native deps change (`@electron/rebuild`), and never as part of routine verification.
- **Permanent tests:** unit/component tests at the TEST-MAP location. E2E goes in the project's Playwright `_electron` suite (headless project for CI).

## 3. Test Types by Stack (where verification tests live)

`emad-project/TEST-MAP.md` is authoritative for a given project. These are the defaults when a type is missing:

| Stack | unit / component | api | db | e2e |
|---|---|---|---|---|
| Odoo | `addons/<m>/tests/test_*.py` (`TransactionCase`), imported in `tests/__init__.py` | `HttpCase.url_open` / JSON-RPC in `tests/test_*_api.py` | `TransactionCase` with ORM reads, constraints, `ir.rule` as a limited user | JS tour `static/tests/tours/*.js` + `HttpCase.start_tour`, `@tagged('post_install', '-at_install')` |
| Next.js / React | colocated `*.test.ts(x)` (vitest/jest + Testing Library) | route handler / server action tests | repository tests against a test DB / Supabase local | Playwright `tests/e2e/*.spec.ts` |
| Electron | colocated `*.test.ts` | IPC handler tests | store/persistence tests | Playwright `_electron` spec |
| Django / FastAPI | `tests/test_*.py` (pytest) | `APIClient` / `TestClient` | `pytest.mark.django_db` / transactional session | pytest-playwright / LiveServer |
| Supabase | — | REST call as a test user | RLS test with two users (allowed + denied), `supabase db reset` | Playwright |
| Go / Rust | `*_test.go` / `#[cfg(test)]` | `httptest` / integration `tests/` | testcontainers / sqlx test DB | Playwright against the dev server |
