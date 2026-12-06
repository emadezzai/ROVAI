---
name: emad-verification
description: "Unified V0-V5 verification engine, automated Project Verification Skill Lifecycle (create, maintain, and execute emad-verify-<app>), multi-stack & Odoo ERP verification drivers, and performance benchmark vetting. Linked directly to Plan, Action, and Review."
---

# Emad Verification & Project Verifier Lifecycle

## Automatic Helper Routing

Load `.agents/skills/emad-principles/references/automatic-delegation.md` and `timesheet.md` only when coordinating helpers or recording time. This skill runs automatically inside `emad-setup` (bootstrap), `emad-02-plan` (Mode 1: Plan), `emad-03-action` (Mode 2: Automatic Lifecycle Execution), and `emad-review` (Mode 3: Independent Audit). The user never needs to trigger verification manually after writing code.

Read `references/verification-scale.md` for the authoritative V0–V5 definitions, R0–R4 risk classes, side gates, and waiver rules, and `references/evidence-protocol.md` for how evidence is produced (only through `tools/evidence.py`; hand-written logs fail validation).

## The V0–V5 Verification Scale

| Level | Meaning | Minimum Required For |
|---|---|---|
| **V0** | Unverified claim | Never acceptable as a final level |
| **V1** | Static checks pass (build, typecheck, lint, syntax) | **R0** (docs, comments, formatting, pure types) |
| **V2** | Behavioral unit/integration tests at stable seam, seen **red then green** | **R1** (pure internal logic with clear test seam) |
| **V3** | Real application surface driven end-to-end as a user + persisted state read back | **R2** (user-facing UI, CLI, API, DB mutations, bug fixes) |
| **V4** | Adversarial verification (`emad-interrogate` + blast-radius proof) + baseline regression lane | **R3** (auth, permissions, billing, migrations, shared core) |
| **V5** | Formal verification or exhaustive statechart check (`emad-formal-verification`), seen failing on a broken variant | **R4** (concurrency, state machines, distributed locks, financial invariants — with V4) |

---

## Product Lifecycle: Project Verification Skill (`.agents/skills/emad-verify-<app>/SKILL.md`)

Every project managed by Emad maintains a living, project-local verification skill `.agents/skills/emad-verify-<app>/SKILL.md` that evolves automatically across the product lifecycle:

1. **Creation (`emad-setup` or first `emad-03-action`):**
   - Inspect the project's primary surface and active Stack Profile(s) from `emad-project/PROJECT.md` (Web UI, CLI, HTTP API, Odoo ERP, Go/Rust Service, Relational DB, or Kit).
   - Generate `.agents/skills/emad-verify-<app>/SKILL.md` containing:
     - **Launch & Readiness:** Exact non-destructive startup command, port/health check, and clean teardown.
     - **Doctor Check:** Pre-flight verification of dependencies, containers, test DB/fixtures, and environment safety (`Production writes: BLOCKED`).
     - **Drive Harness (Stack-Aware):**
       - **Web / Next.js / React (`nextjs-react`):** Build + typecheck + headless Playwright script driving routes/forms + DOM/network/console assertions + state readback.
       - **API / Backend (`python-web-api`, `typescript-node`, `go-service`, `rust-service`):** Lint/typecheck + test runner (`pytest`, `vitest`, `go test -race`, `cargo test`) + live HTTP/RPC requests asserting status codes, payloads, and DB persistence.
       - **Odoo ERP (`odoo-erp`, merged `verify-odoo`):**
         1. *Doctor & Auto-Discovery:* Detect running Odoo & Postgres Docker containers, database name, HTTP port, and custom modules (`__manifest__.py`).
         2. *Module Upgrade:* Run `odoo -c <config> -d <db> -u <modules> --stop-after-init --http-port=8079` to prove schema, XML views, and ACLs load cleanly.
         3. *Transactional Test Suite:* Run `odoo -c <config> -d <db> --test-enable --test-tags=<tags> --stop-after-init --http-port=8079`.
         4. *Live ORM Operational Cycle:* Execute transactional ORM assertions (`scripts/live_cycle.py` or Universal ORM Sanity Check verifying registry compilation, module installation state, model rules, and clean rollback).
         5. *Playwright UI Proof:* When XML views/menus/actions change, drive the browser via `emad-live-testing` and capture inspected screenshots.
       - **Database Migrations (`relational-db`):** Apply forward migration (`upgrade`), verify schema/indexes and backfill, test rollback (`downgrade`), and re-apply (`upgrade`) to prove idempotency.
     - **Record-Proof Recipes:** For every UI surface, an `evidence.py screenshot` (or Playwright + `attach`) recipe with the real URLs and test login. For every data store in `STACK.json`, a read-only `evidence.py snapshot` query per important table (Supabase: REST read as a test user, which also proves RLS).
     - **Feature Verification Map:** A living index (`references/feature-map/` or table in `SKILL.md`, modeled on `references/feature-map-example/`) mapping each implemented feature and `AC-NN` to its automated verification command and expected state readback.
2. **Continuous Maintenance (`emad-03-action`):**
   - Whenever `emad-03-action` implements a new feature, modifies routes/commands/models/migrations, or fixes a bug, it **automatically updates** `.agents/skills/emad-verify-<app>/SKILL.md` to add or refresh the feature's verification scenario before running the verification suite.
3. **Automatic Execution (`emad-03-action`):**
   - Immediately after code changes and guards complete in `emad-03-action`, the agent **automatically executes** `.agents/skills/emad-verify-<app>/SKILL.md` (and `emad-live-testing` for browser UIs) without waiting for the user to ask.

---

## Mode 1: Plan (Automatically invoked inside `emad-02-plan`)

1. Read `emad-project/PROJECT.md` and `<NNN>-<slug>-design.md`.
2. Assign every `AC-NN` its Risk Class (`R0`–`R4`) and Required Level (`V1`–`V5`, never below class minimum).
3. Name the test type (`unit` / `component` / `api` / `db` / `e2e`) and the test file in the `Method` (from `python3 tools/test_map.py for <files>`: update an existing test or create one at the project's location). Specify the concrete `Method`, `Driver` (`emad-verify-<app>`, `emad-live-testing`, test runner, `emad-interrogate`, or `emad-formal-verification`), and target `Evidence` path under `verification/<NN>-<ac-slug>/`.
4. Add side gates: `regression` for changed existing behavior, `perf` for performance claims (using the Benchmark Vetting Checklist below), and `environment` safety.
5. Write `02-verification-plan.md` in concise English using `references/verification-plan-template.md`.
6. Run `python3 tools/validate_feature.py emad-project/<NNN-slug> --plan-only` and fix any reported issue.

---

## Mode 2: Automatic Execute (Automatically invoked inside `emad-03-action`)

Immediately after code implementation and code/test/ponytail guards finish in `emad-03-action`, run this verification sequence automatically:

1. **Create or Update Project Verifier:** Ensure `.agents/skills/emad-verify-<app>/SKILL.md` includes the current feature's journeys and assertions.
2. **Run against the live dev loop** (`python3 tools/devloop.py start`, never a packaged build) and **run the permanent project tests** listed by `python3 tools/test_map.py affected`.
3. **Create Dedicated Numbered Evidence Folders (via `tools/evidence.py`, never by hand):**
   - Inside `emad-project/<NNN-slug>/verification/`, create one isolated numbered folder per verification check (e.g., `verification/01-ac01-flow/`, `verification/02-ac02-negative/`).
   - Store all real execution artifacts inside each numbered folder:
     - `run.log`: Exact command executed, exit code, and stdout/stderr output.
     - `screenshot.png`: Real visual screenshots captured and inspected via `emad-live-testing` (when a UI exists).
     - `playwright-report.json`: Playwright JSON reporter output with a passing browser test for each UI AC.
     - `db-proof.json` / `state-proof.txt`: Persisted state read back from the database, filesystem, or API after the operation.
4. **Climb V1 → V5 per AC:**
   - **V1 (Static):** Run `build`, `typecheck`, and `lint` from `PROJECT.md`.
   - **V2 (Seam Tests):** Run unit/integration tests (`emad-tdd`) at the agreed seam; confirm new tests were seen failing before passing.
   - **V3 (Real Surface & Full Lifecycle):** Execute `.agents/skills/emad-verify-<app>/SKILL.md` and `emad-live-testing` end-to-end. Read back the persisted state. For every UI/interface AC, capture `screenshot.png` + `run.log` + `playwright-report.json`, execute the bounded 2-pass **Visual Loop Feedback** (`Capture -> Inspect -> Fix -> Re-verify`), record `## Visual Loop Feedback` in `03-verification-report.md`, and run `python3 tools/visual_e2e_gate.py verify emad-project/<NNN-slug>`.
   - **V4 (Adversarial & Blast Radius):** Run `emad-interrogate` on R3/R4 ACs and shared-code diffs, plus baseline regression.
   - **V5 (Formal / Statechart):** Run `emad-formal-verification` on R4 ACs, confirming failure on a broken variant first.
5. **Fix & Rerun on Failure:** If any check fails, run `python3 tools/memory.py recall --error-file <run.log>` first, fix the root cause in code, rerun affected checks automatically, and record the lesson (`tools/memory.py add`). Never weaken a test or fabricate output. Evidence captured before a code fix is STALE and must be re-captured.
6. **Write Unified Report & Validate:**
   - Write `03-verification-report.md` in concise English using `references/verification-report-template.md`.
   - Run `python3 tools/validate_feature.py emad-project/<NNN-slug>` and resolve every error until it prints `PASS`.
   - Update the `Verification` column in `emad-project/INDEX.md` (e.g., `V3/V3 PASS`).

---

## Mode 3: Independent Audit (Automatically invoked inside `emad-review`)

1. Run `python3 tools/evidence.py verify emad-project/<NNN-slug> --fresh` (integrity + freshness). Do not trust claims without files: open every evidence path listed in `03-verification-report.md`, verify `run.log` / `screenshot.png` / `playwright-report.json` / `state-proof.txt` exist and match the current head, and rerun the fastest decisive verification command.
2. Fail any AC where `Achieved < Required` without a recorded user waiver in `02-verification-plan.md`, or where evidence comes from a mock/proxy instead of the real surface.
3. Run `python3 tools/validate_feature.py emad-project/<NNN-slug>` to confirm machine validation passes.

---

## Performance Benchmark Vetting Checklist (Merged `benchmark-checklist`)

Before reporting any performance number or speedup claim in `03-verification-report.md`:
1. **Work actually happened:** Confirm the benchmarked code path executed the full workload and did not short-circuit, error out silently, or hit a trivial cache.
2. **Baseline parity:** Run baseline and head on the same hardware, dataset, warmup count, and flags.
3. **Distribution, not single run:** Report median and p95/min-max across multiple runs after warmup.
4. **Explain the bottleneck (`explain-the-number`):** Name the physical bound (CPU, I/O, network, allocations) and why the change moved the number by that magnitude.

## Emad output and next step

**Integrated Helper — V0-V5 Verification Engine, Multi-Stack/Odoo Drivers & Verifier Lifecycle.** Output: Automated generation/maintenance/execution of project verifier, 02-verification-plan.md, and 03-verification-report.md.

- **On pass:** In Plan, validate `02-verification-plan.md` with `--plan-only`; in Action, automatically maintain/run the project verifier, write `03-verification-report.md` and `verification/NNN-*/`, validate with `validate_feature.py`, and proceed to `emad-code-review` and `emad-review`.
- **On gap/fail:** If a required verification level fails, fix the root cause in `emad-03-action` and rerun; never downgrade a level without a user waiver.

- Load `.agents/skills/emad-principles/references/automatic-delegation.md` and `timesheet.md` only when coordinating helpers or recording time; automatically execute applicable helpers within the current stage without asking the user to pick internal skills.
- Record start, pause, resume, and stop in `emad-project/timesheet.jsonl` via `tools/timesheet.py` with measured AI working time and an explicit ordinary-developer human estimate.

### Output & Token Discipline

- All files written to `emad-project/` and all technical artifacts must be in concise **English** (`emad-caveman` & `emad-ponytail` discipline: zero fluff, zero duplicate files).
- **Human-Gated GitHub Push:** Never execute `git push` automatically; always run all pre-push checks first and wait for explicit human approval ("Okay, push").
- End every orchestrator run with this concise summary block only:

```text
## Summary
- Status: DONE | IN_PROGRESS | BLOCKED (reason)
- Next step: <concrete next action + owning stage (`emad-01-design` | `emad-02-plan` | `emad-03-action`)>
- Timing: AI actual <duration>; Human actual <duration or N/A>; Human estimate <minutes + basis>; Ledger `emad-project/timesheet.jsonl`
- Ready for next stage: YES | NO — <reason>
```

State the actual verified artifact paths before handing off; a handoff note is never a substitute for executed evidence.
