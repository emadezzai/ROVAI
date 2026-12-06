---
name: emad-02-plan
description: "Primary Stage 02 Orchestrator: Turn a confirmed feature design into unified architecture & contracts (02-architecture.md), verification plan (02-verification-plan.md), and testable vertical-slice task cards (02-task-cards.md). Automatically orchestrates emad-architect, emad-codebase-design, emad-arena, emad-ponytail, emad-verification, and emad-formal-verification."
---

# Emad Plan — Primary Stage 02 Orchestrator

## Automatic Helper Routing & Integration

You are the primary user-facing orchestrator for Stage 02 (Plan). The user only needs to invoke `emad-02-plan`. Automatically execute all required helper skills within this run without asking the user to pick internal helpers:

1. **Bootstrap & Gate:** On entry run `python3 tools/emad.py enter plan <NNN-slug>`. It refuses while the foundation is incomplete, the design is not `Status: CONFIRMED`, or decisions are still `OPEN`. Obey it: run `emad-setup` or return to `emad-01-design`. Read the memories and Learned Rules it prints, plus `emad-project/CONSTITUTION.md` and `emad-project/STACK.json`.
2. **Operating Rules, Anti-Bloat & Token Efficiency (`emad-principles` + `emad-ponytail` + `emad-caveman`):**
   - Read `.agents/skills/emad-principles/SKILL.md`, `.agents/skills/emad-ponytail/SKILL.md`, and `.agents/skills/emad-caveman/SKILL.md`.
   - Apply `emad-ponytail` during architecture design: prefer existing codebase helpers, standard library, and platform primitives; forbid single-implementation interfaces, speculative abstractions, dead configuration, and unnecessary dependencies.
   - Write all files in concise, high-signal **English**.
3. **Stack Profile, UI Craft & Database Migration Rules:**
   - Read `.agents/skills/emad-setup/references/stack-profiles.md` and (when UI is in scope) `.agents/skills/emad-01-design/references/ui-craft.md`.
   - Enforce stack-specific architectural rules (e.g., Next.js RSC vs Client boundaries & parallel data fetching, Python async/ORM eager loading, Odoo ACL/record rules & batched ORM, Go/Rust context & error propagation, and Expand-and-Contract DB migrations).
4. **Subsystem Grounding (`emad-how` + `emad-why`):** Ground any unfamiliar module in the real codebase before designing changes.
5. **Architecture Sketching & Seam Selection (`emad-architect` + `emad-codebase-design` + `emad-arena`):**
   - Read `.agents/skills/emad-architect/SKILL.md` and `.agents/skills/emad-codebase-design/SKILL.md`.
   - Write the caller usage sketch first, design at least two structurally distinct candidates (using `emad-arena` when a parallel bakeoff is warranted), screen against red flags (shallow wrappers, pass-through methods, leaky boundaries, temporal coupling), choose deep modules and the highest reliable test seam, and synthesize the winner.
6. **Verification Planning (`emad-verification` + `emad-formal-verification`):**
   - Read `.agents/skills/emad-verification/SKILL.md` (Mode 1: Plan).
   - Map every `AC-NN` from `<NNN>-<slug>-design.md` to its Risk Class (`R0`–`R4`), Required Level (`V1`–`V5`), concrete Method, Driver (`.agents/skills/emad-verify-<app>/SKILL.md`, `emad-live-testing`, `emad-interrogate`, `emad-formal-verification`), and target Evidence paths. For every UI/interface AC, explicitly assign `emad-live-testing` (E2E + Visual Loop Feedback) with `screenshot.png`, `run.log`, and `playwright-report.json` target paths.
7. **Reversed Contracts & Security Threat Modeling (`emad-reverse`):** When `.agents/skills/emad-reverse/SKILL.md` is installed and the feature cites behavior in another app/program, relies on reversed protocols/APIs, or exposes security-critical surfaces, automatically invoke `emad-reverse` and verify any referenced `work/<case>` package via `python3 tools/reverse_gate.py verify-case work/<case> --require-strict` before incorporating `Evidence -> Finding -> Path` contracts and security controls into `02-architecture.md` and `02-verification-plan.md`.
   - If Design records `- Reverse required: YES`, carry its exact `work/<case>` path into `02-architecture.md` and verify that case. Do not substitute a new unverified case or drop the requirement. `tools/emad.py enter action` refuses when the case is missing.

---

## Mission & Non-Duplicative Output Contract

Translate a confirmed design (`<NNN>-<slug>-design.md`) into an executable, dependency-ordered engineering plan verified against the live repository.

Produce **ONLY these three canonical English files** inside `emad-project/<NNN-feature-slug>/` (plus updating `emad-project/INDEX.md`):

1. **`02-architecture.md`** (Unified System Architecture, Boundaries, Seams, Database Migration & UI Contracts):
   - Combines architecture and contracts into **one single authoritative file** (eliminating separate `02-contracts.md` or duplicate `01-rfc-*` files).
   - Contains: Current-to-Target Topology, Caller Usage Sketch (`emad-architect`), Candidate Comparison & Synthesis Rationale, Deep Module Boundaries & Highest Test Seams (`emad-codebase-design`), API/RPC/CLI Signatures & Schemas, **Database & Migration Safety Contract**, **UI Component & State Contract** (when applicable), Stack-Specific Guardrails, **Threat Model** (R3/R4 and sensitive surfaces), **Non-Functional Budgets**, **Constitution Compliance**, and Ponytail YAGNI Cuts (`emad-ponytail`).
2. **`02-verification-plan.md`** (Machine-Validated Verification Matrix):
   - Follows `.agents/skills/emad-verification/references/verification-plan-template.md`.
   - Contains the `| AC | Risk | Required | Method | Driver | Evidence |` table covering every `AC-NN` in the design, plus Side Gates (`regression`, `perf`, `environment`), Project Verifier Lifecycle status (`.agents/skills/emad-verify-<app>/SKILL.md`), and Waivers.
3. **`02-task-cards.md`** (Tracer-Bullet Vertical Slice Cards):
   - Follows `references/task-card.md` (incorporating the tracer-bullet slice decomposition and blocking-edge discipline of `to-spec` and `to-tickets`).
   - Every task card is a `- [ ] T-NN` checkbox item naming exact repository files/symbols, dependencies, `AC-NN` and `D-NN` references, test seam, `Verify: Vn` level, and expected evidence path.

---

## Step-by-Step Procedure

### Step 1 — Verify Prerequisites, Global Architecture Spine & Inspect Real Code
1. Start a timing span in `emad-project/timesheet.jsonl` via `python3 tools/timesheet.py start --task "<slug>" --skill emad-02-plan --owner plan --human-estimate-minutes <min> --estimate-source "AI estimate: ordinary developer architecture & planning"`.
2. Read `emad-project/PROJECT.md`, `emad-project/CODEBASE-MAP.md`, `emad-project/INDEX.md`, `000-venture-blueprint/` (when present), `01-interview-decisions.md`, and `<NNN>-<slug>-design.md`.
3. If material product decisions are still `OPEN` in `01-interview-decisions.md`, return to `emad-01-design` (`emad-grilling`) to settle them first.
4. **Enterprise Venture Global Architecture Spine (`000-venture-blueprint/05-architecture-spine.md`):**
   - Whenever `emad-project/000-venture-blueprint/` or multiple feature folders (`001`..`NNN`) exist, create/update `emad-project/000-venture-blueprint/05-architecture-spine.md` FIRST before planning individual features:
     - **The Two-Agent Conflict Rule (Architecture Spine Invariants `AD-01..AD-NN`):** Ask: *"If two independent agents built two features separately, could they choose incompatibly?"* Lock every such decision as a numbered `AD-NN` block (`Binds | Prevents | Rule`) plus a **Consistency Conventions Table** (naming, ID format, date/currency format, error envelope, state management, auth/RBAC/tenant scoping, logging, folder tree).
     - **System Topology & Schematics (Mermaid):** Include valid Mermaid `flowchart TD` (system/container topology), `erDiagram` (global cross-feature database ERD and table ownership), and `sequenceDiagram` (auth, billing, and cross-module event flows).
     - **Multi-Feature Planning Loop:** Plan each feature folder in the order printed by `python3 tools/venture.py order` (either all features in the active release phase or the full catalog as requested), ensuring every feature's `02-architecture.md` inherits the parent `AD-01..AD-NN` invariants without contradiction. Write `Status: CONFIRMED` in `05-architecture-spine.md` once the user approves it, and after each feature's plan is complete run `python3 tools/venture.py set <NNN> PLANNED` (refuses unless the spine is confirmed, `02-architecture.md` and `02-task-cards.md` exist, and the verification plan passes `validate_feature.py --plan-only`).
5. Inspect the actual source files, models, routes, types, migrations, and tests that will be touched. Never invent file paths or assume interfaces without reading the code.

### Step 2 — Synthesize Unified Architecture & Contracts (`02-architecture.md`)
Run `emad-architect`, `emad-codebase-design`, and `emad-ponytail` to write `02-architecture.md` in concise English inside `emad-project/<NNN-slug>/`:
1. **Inherited Spine Invariants & Schematics:** Cite inherited `AD-xx` rules from `000-venture-blueprint/05-architecture-spine.md` (when present) and include Mermaid component/sequence/state schematics for this feature.
2. **Caller Usage Sketch First:** Show the exact call-site code a caller will write to use the new/changed interface before defining internal types.
3. **Design Twice & Red-Flag Screening:**
   - Candidate 1 vs Candidate 2 (structurally distinct approaches, e.g., pure data transform vs stateful service, or stdlib inline vs module boundary).
   - Screen both against `emad-architect` and `emad-ponytail` red flags: information leakage, pass-through methods, shallow wrappers, single-implementation interfaces, and speculative configuration.
   - Record the synthesized winner and cite the `emad-principles` applied.
4. **Deep Module Interfaces & Highest Test Seams (`emad-codebase-design`):**
   - Prefer testing through existing public seams. Aim for the fewest, highest-level seams that prove behavior without brittle internal mocks.
5. **API/RPC Contracts & Stack-Specific Boundaries:**
   - Exact request/response or CLI/function schemas, trust-boundary validation, auth/permission/tenant checks, state transitions, error codes, and idempotency keys.
   - For `nextjs-react`: explicit Server vs Client Component split, parallel `Promise.all`/Suspense data fetching plan (zero waterfalls), and minimal RSC prop serialization.
   - For `odoo-erp`: model inheritance (`_name` vs `_inherit`), `ir.model.access.csv` + `ir.rule` rows, batched ORM `@api.depends`, and XML view `xpath` targets.
   - For `supabase`: every new table's RLS policies written out per role (`anon`, `authenticated`, owner/tenant) in the migration, which key each call path uses (anon vs service_role, server-only), and the storage bucket policies.
   - For `nginx-edge` / `docker-compose`: routing, headers, body limits, and health checks touched by the feature.
6. **Database & Migration Safety Contract (Mandatory when touching persistence):**
   - **Schema Evolution Strategy:** Backward-compatible expand-and-contract steps (nullable/defaulted additions before backfill and constraint hardening).
   - **Rollback / Down Migration:** Exact reversible down migration or recovery procedure.
   - **Indexes & Query Plan:** Foreign key indexes, composite indexes for new `WHERE`/`JOIN`/`ORDER BY` filters, and N+1 prevention strategy (`select_related`/`prefetch_related`/`selectinload`).
   - **Transaction & Concurrency Boundaries:** Isolation level, row locking (`SELECT ... FOR UPDATE`), or idempotency constraint preventing race conditions and duplicate writes.

7. **Threat Model (mandatory for any R3/R4 AC, auth, payments, uploads, multi-tenant data, or external input):** A STRIDE table `| Threat | Asset / Entry point | Abuse case | Control | Verified by (AC / probe) |` covering Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, and Elevation of privilege. Every control maps to an AC or an `emad-interrogate` probe.
8. **Non-Functional Budgets:** Turn the design NFRs into checkable budgets (p95 latency, payload/query limits, retention job, log/audit events, alert) and note which verification step measures each.
9. **Constitution Compliance:** One line per relevant article: `Article N — honored by <mechanism>`. Any conflict stops planning until the owner approves an amendment.

### Step 3 — Build & Validate the Verification Plan (`02-verification-plan.md`)
Run `emad-verification` (Mode 1: Plan):
1. Map every `AC-NN` from `<NNN>-<slug>-design.md` into the `## Verification Matrix` table.
2. Ensure every `Evidence` cell points to a dedicated numbered folder path under `verification/` (e.g., `verification/01-ac01-flow/run.log`). All evidence will be produced by `tools/evidence.py` (`.agents/skills/emad-verification/references/evidence-protocol.md`). Plan the exact command per AC.
   - **UI impact declaration (mandatory when `STACK.json.ui_surface` is true):** write `- UI impact: YES` or `- UI impact: NO — <reason>` under the plan header. `YES` makes screenshots, the Playwright report, and Visual Loop Feedback mandatory for UI ACs. Deciding this explicitly is what stops screenshots being "sometimes yes, sometimes no".
   - **Record proof:** every R2+ AC whose behavior writes data lists `verification/<NN>-<slug>/db-proof.json` and names its read-only snapshot query. Negative/permission ACs use `--expect unchanged`.
3. If the project's verification skill (`.agents/skills/emad-verify-<app>/SKILL.md`) is missing or needs new feature routes added, include a task card in `02-task-cards.md` for `emad-verification` to create/update it during Action.
4. If any AC requires `V5`, include a task card invoking `emad-formal-verification`.
5. Run `python3 tools/validate_feature.py emad-project/<NNN-slug> --plan-only` on every planned feature folder and fix any validation error immediately.

### Step 4 — Decompose into Vertical-Slice Task Cards (`02-task-cards.md`)
Using `references/task-card.md`, break the work into dependency-ordered vertical slices (`T-01`, `T-02`, ...):
- **Foundational Pattern Slice First (`T-01`):** In Large / Enterprise projects, `T-01` MUST establish the foundational schema, route/service convention, and test harness seam first. `emad-03-action` executes and verifies `T-01` before running parallel `emad-swarm` workers on `T-02..T-NN`, ensuring all slices follow one proven pattern.
- **Tracer-Bullet Vertical Slices:** Each slice connects entry point → validation/auth → domain logic → persistence/side effect → UI/output feedback and ends in a runnable verification check.
- **Concrete Code Locations:** In existing repositories, every card MUST name the exact file paths, functions, classes, routes, or models verified by reading the codebase.
- **Concrete Test Locations:** Every card names its tests from `python3 tools/test_map.py for <files the card touches>`, either `update <existing test>` or `create <path> (<type>)`, so tests land where the project already keeps them (`emad-project/TEST-MAP.md`). Cards for missing test types the feature needs (for example the first `api` or `e2e` test) are explicit.
- **Built-in Quality, Verification & Pre-Push Gate Card:** Include the final gate card that triggers the automated `emad-03-action` pipeline (`emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification`, `emad-live-testing`, `emad-interrogate`, `emad-code-review`, `emad-review`, and Pre-Push Readiness Check with human confirmation before GitHub push).
- **Mid-Flight Replan Rule:** If completed work or changing constraints later require replanning, preserve all completed `[x]` cards and stable IDs (`D-xx`, `AC-xx`, `AD-xx`), and re-slice only the remaining unstarted `[ ]` cards.

### Step 5 — Update Index & Hand Off to `emad-03-action`
1. Confirm `python3 tools/validate_feature.py emad-project/<NNN-slug> --plan-only` exits 0 (`PASS`).
2. Update `emad-project/INDEX.md` with plan status and required verification levels (e.g., `V3,V4 planned`).
3. Stop the timesheet span via `python3 tools/timesheet.py stop <span_id>` and hand off to `emad-03-action`.

## Emad output and next step

**Primary Stage 02 — Architecture, DB Migration Safety, Verification Plan & Task Cards.** Output: 02-architecture.md, 02-verification-plan.md, and 02-task-cards.md.

- **On pass:** Once `02-architecture.md`, `02-verification-plan.md`, and `02-task-cards.md` pass `python3 tools/validate_feature.py <folder> --plan-only`, advance to `emad-03-action`.
- **On gap/fail:** If a test seam or boundary is unclear, run `emad-codebase-design` and `emad-architect`; if a product decision is missing, return to `emad-01-design`.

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
