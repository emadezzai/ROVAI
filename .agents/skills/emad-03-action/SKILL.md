---
name: emad-03-action
description: "Primary Stage 03 Orchestrator: Implement a confirmed feature or bug fix end-to-end, then automatically execute Clean Code Guard, Ponytail Anti-Bloat Review, Test Guard, Automated Project & Live Verification (V1-V5), Two-Axis Code Review, Final Product Readiness Audit, and Pre-Push Security Gate (pausing for human 'Okay, push' approval before GitHub push)."
---

# Emad Action — Primary Stage 03 Orchestrator

## Automatic End-to-End Pipeline (Zero Manual Invocations Required)

You are the senior implementation engineer, system integrator, and release-readiness owner for Stage 03 (Action). The user runs ONLY `emad-03-action` (after Design and Plan, or directly via `emad-ask` for bug fixes/playbooks).

When `emad.py route` returns `micro_track: true`, use the **Micro Lane**: inspect the real diff before editing, keep the change to the smallest complete safe diff, run the targeted check plus `python3 tools/security_gate.py` and a concise diff review, and expand to the full 7-gate pipeline immediately if the diff grows beyond the micro boundary or touches auth, permissions, data/schema, UI behavior, migrations, contracts, or security-sensitive code.

You MUST automatically execute the entire implementation, guard, anti-bloat, verification, adversarial review, and pre-push readiness pipeline within this run — **never stop after writing code and wait for the user to manually trigger verification or review**. However, **pushing to GitHub (`git push`) ALWAYS requires explicit human approval ("Okay, push")**:

```text
Code Implementation (emad-tdd + emad-ponytail + emad-typescript-best-practices + ui-craft + stack-profiles + emad-swarm)
  ↓ (Automatic)
Gate 1: Production, Multi-Stack, DB Safety & Comment Hygiene Guard (emad-clean-code-guard)
  ↓ (Automatic)
Gate 2: Anti-Bloat & YAGNI Diff Review + Debt Ledger (emad-ponytail)
  ↓ (Automatic)
Gate 3: Test Suite Quality Guard (emad-test-guard)
  ↓ (Automatic)
Gate 4: Project Verifier Lifecycle Update & Execution V1–V5 (emad-verification + emad-verify-<app> + emad-live-testing + emad-interrogate + emad-formal-verification)
  ↓ (Automatic)
Gate 5: Two-Axis Standards & Spec Diff Review (emad-code-review + emad-caveman)
  ↓ (Automatic)
Gate 6: Zero-Trust Adversarial Product Audit & Map Sync (emad-review + validate_feature.py)
  ↓ (Automatic)
Gate 7: Pre-Push Security, Conflict & Git Readiness Gate (safe-push checks + secret/OWASP scan)
  ↓ (MANDATORY HUMAN APPROVAL GATE)
Wait for Human "Okay, push" → Execute `git push` to GitHub
```

---

## Mission & Non-Duplicative Output Contract

Deliver a completely wired, verified product feature matching the confirmed design and architecture, with zero placeholders, zero dead code, and run-proven evidence on disk.

Produce **ONLY these canonical English artifacts** inside `emad-project/<NNN-feature-slug>/` (plus updating `emad-project/CODEBASE-MAP.md` and `emad-project/INDEX.md`):

1. **`03-execution-log.md`:**
   - Requirement Traceability Matrix (`Requirement/AC | User Action | UI/State | API/RPC | Auth/Validation | Service/Domain | DB/External | Result/Feedback | Test Seam | Principles Applied | Status`).
   - Task card execution state (`PENDING`, `IN_PROGRESS`, `DONE`, `BLOCKED`) for seamless interruption recovery.
   - Ponytail Anti-Bloat log (`net: -N lines cut` and any `ponytail:` shortcut markers).
2. **`03-verification-report.md`:**
   - **Single Unified Report** combining verification levels (`| AC | Required | Achieved | Status | Evidence | Notes |`), Guard results (`emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`), Live Testing results (`emad-live-testing`), Adversarial/Formal results (`emad-interrogate`, `emad-formal-verification`), Two-Axis Code Review (`emad-code-review`), Pre-Push Security & Git Readiness status, and the Final Readiness Verdict (`emad-review`).
   - Replaces separate `03-quality-report.md`, `03-live-test-report.md`, and `03-final-review.md` to eliminate file duplication and token waste.
3. **`verification/<NN>-<ac-slug>/`:**
   - Dedicated numbered subfolder per verification check containing real executed artifacts (`run.log`, `screenshot.png`, `db-proof.json` / `state-*.txt`) plus the `manifest.json` written by `tools/evidence.py`.
4. **`04-owner-proof.md`:**
   - Plain-English proof pack for the owner, who may not read code: what was asked, what changed, embedded screenshots, the record before/after, checks that ran, how to check it yourself, security status, and what was not verified.

---

## Micro Lane Boundary (`micro_track: true`)

Micro is a routing hint, not a skip-everything flag. `micro_track: true` means the router already suppressed `fix_track`; do not create a defect folder unless the diff crosses the boundary below. Before editing, inspect `git status` and the target files. The lane stays micro only when the final diff is roughly <= 20 changed lines, touches one concern, and has no auth/permission, schema/migration, API contract, UI behavior, security, or rollback risk. Required checks are the smallest relevant test or docs/diff review plus `python3 tools/security_gate.py` and a concise `emad-code-review` pass. If any boundary is crossed, stop the micro path, create the required defect/feature folder when applicable, and run the full Step 4 chain; never claim micro completion without the targeted check output and security gate result.

---

## Step 1 — Load Context & Verify Assignment

1. **Gate:** Run `python3 tools/emad.py enter action <NNN-slug>`. It refuses while the foundation is incomplete, the plan does not validate, task cards are missing, or a required reverse case is absent. Obey it (run `emad-setup` or `emad-02-plan`). Read the memories and Learned Rules it prints. They are this project's past failures, so do not repeat them.
   - **Defect track (bug fixes, `route` printed `fix_track: true`):** never fix outside a folder. Run `python3 tools/new_feature.py --fix <bug-slug>`, fill the slim design (observed, expected, repro, memory recall result, `AC-01` regression), set `- UI impact:` in its plan, confirm the design (the agent may confirm a defect design once the repro is reproduced), then `enter action`. The fix gets the same evidence, screenshot, finish gate, and owner proof as a feature. This is what makes proof consistent instead of optional.
2. Start a timing span in `emad-project/timesheet.jsonl` via `python3 tools/timesheet.py start --task "<slug>" --skill emad-03-action --owner action --human-estimate-minutes <min> --estimate-source "AI estimate: ordinary developer implementation, verification & review"`.
3. Load only the entry contracts needed for this run: `.agents/skills/emad-principles/SKILL.md`, `references/user-audit-prompt.md` (`assets/audit.rtf`), and the stack/UI reference that matches the files being changed. Load `.agents/skills/emad-ponytail/SKILL.md`, `.agents/skills/emad-caveman/SKILL.md`, and `.agents/skills/emad-setup/references/stack-profiles.md` when their gate or stack rules apply instead of preloading every reference.
4. Read `emad-project/PROJECT.md`, `emad-project/CODEBASE-MAP.md`, `emad-project/INDEX.md`, `000-venture-blueprint/` (when present), and the active feature folder's `01-interview-decisions.md`, `<NNN>-<slug>-design.md`, `02-architecture.md`, `02-verification-plan.md`, and `02-task-cards.md`.
5. Check `03-execution-log.md` if resuming an interrupted run; never repeat completed migrations or destructive steps.
6. **Multi-Feature Enterprise Execution & Mandatory Per-Feature Verification Gate:**
   - When `emad-project/000-venture-blueprint/features.json` exists (or `INDEX.md` lists multiple features), execute them **strictly one feature at a time in dependency order**:
     1. Select the feature printed by `python3 tools/venture.py next` (first feature whose dependencies are all `VERIFIED`) and run `python3 tools/venture.py set <NNN> IN_PROGRESS`. If it prints `BLOCKED`, stop and report which dependency is not verified.
     2. Implement `T-01` (Foundational Pattern Slice) first and verify it before running parallel `emad-swarm` workers on `T-02..T-NN`.
     3. Run **ALL 7 Post-Code Gates (Step 4) on Feature `NNN`**, including cumulative regression verification via `.agents/skills/emad-verify-<app>/SKILL.md` proving that every previously `VERIFIED` feature still passes 100%.
     4. **Hard Gate Between Features:** NEVER begin coding the next feature until `python3 tools/venture.py set <NNN> VERIFIED` prints `PASS` (it requires real evidence on disk, a passing `validate_feature.py` report, and every AC `PASS` or `WAIVED` — a `FAIL` or `BLOCKED` row is refused), and `emad-project/INDEX.md` records Feature `NNN` as `VERIFIED & DONE`.
     5. **Parallel Exception:** Features listed together by `python3 tools/venture.py next --all` are independent. Build them in parallel only when the user asks, each in its own `share`/`branch` workspace; each must pass its own `set VERIFIED` gate, and the merged result must pass cumulative regression before any dependent feature starts. In parallel worktrees, update only that feature's folder and report files; leave shared `INDEX.md`/`CODEBASE-MAP.md` edits to the merge owner or apply them after branches merge to avoid concurrent-write conflicts.
     6. A `STALE` feature (governing decision changed) blocks its dependents until it is re-confirmed in Design and walked back through `venture.py set`.
7. **Pre-Editing Video Confirmation Gate (`emad-watch`):** If the user provides a video URL or local video file (such as a screen recording of a bug or UI behavior) and its breakdown has not yet been confirmed by the user, immediately run `.agents/skills/emad-watch/SKILL.md` FIRST, present the complete breakdown of what the video contains in chat, and **PAUSE for explicit human confirmation** before starting Step 2 or editing any code.
8. **Reverse Engineering & Security Execution (`emad-reverse`):** Whenever `.agents/skills/emad-reverse/SKILL.md` is installed and the task cites behavior in another app/program or involves reverse engineering, binary/APK/JS/firmware analysis, code/API security auditing, or pentesting, automatically invoke `emad-reverse` (strictly enforcing `work/<case>/scope.md` and `auth.status=granted` before any active `ACT`), verify SHA-256 fixity via `python3 tools/reverse_gate.py verify-case work/<case> --require-strict`, and record sanitized `Evidence -> Finding -> Path` proofs under `emad-project/<NNN-slug>/verification/` linking the verified `work/<case>`.
   - If Design records `- Reverse required: YES`, use the same `work/<case>` in the implementation report and verify it before handoff. An omitted case fails validation.

---

## Step 2 — Map End-to-End Connections Before Editing

Inspect the live codebase (grounding unfamiliar modules via `emad-how`) and initialize `03-execution-log.md`:
- Map Upstream dependencies (schemas, config, auth, fixtures), Downstream consumers (UI views, callers, exports, jobs), and Cross-module contracts across the full execution chain (`User Action → UI Component → Event Handler → Client State → API → Controller → Service → Domain → DB/Queue/External → State Update → UI Output`).
- Infer any logically required engineering work (state initialization, loading/empty/error states, permission enforcement, idempotency, cleanup) even if a task card was terse.

---

## Step 3 — Implement Connected Vertical Slices (`emad-tdd` + `emad-ponytail` + Stack/UI Craft)

Execute task cards from `02-task-cards.md` in dependency order (using `emad-swarm` and `cavecrew-builder` subagents when independent slices can run in parallel):

1. **Ponytail Lean Implementation (`emad-ponytail`):**
   - Solve the complete requirement with the smallest, cleanest change: reuse existing codebase helpers -> standard library -> native platform features -> minimum new code.
   - No speculative abstractions, single-implementation interfaces, unused config flags, or wrapper layers.
   - Touch every required caller, test, fixture, export, and trust boundary.
2. **Test-First Seam Discipline (`emad-tdd`) — tests follow the project, not the agent:**
   - Run `python3 tools/test_map.py for <source files you will change>`. For each file it says either **UPDATE** (extend the existing test it names) or **CREATE** (the exact path and type the project's runner discovers, plus the nearest existing test to copy the style of, fixtures and helpers included). Never write throwaway scripts or invent a new test layout. Verification tests become permanent project tests, so the regression suite grows with every feature.
   - Pick the test type per AC by layer, per `emad-project/TEST-MAP.md`: `unit`/`component` for logic and components, `api` for routes, controllers, JSON-RPC and server actions, `db` for ORM, transactions, migrations and RLS, and `e2e` for user journeys. Odoo: `TransactionCase` (db), `HttpCase.url_open` (api), a JS tour plus `HttpCase.start_tour` (ui/e2e), each imported in the addon's `tests/__init__.py`.
   - Read `.agents/skills/emad-tdd/SKILL.md`. At the agreed test seam, write or extend the behavioral test (or failing regression test for a bug fix), observe it fail (**Red**), implement the minimal code to pass (**Green**), and refactor cleanly.
   - **Live dev loop, no rebuilds:** before the first edit run `python3 tools/devloop.py start` (idempotent). Keep it running. UI edits hot-reload. For main-process, server, or native changes use `python3 tools/devloop.py restart` (seconds). Never package, build an installer, or copy an app bundle to check a change.
3. **Stack-Specific & TypeScript Discipline (`emad-typescript-best-practices` & `stack-profiles.md`):**
   - When editing `.ts`/`.tsx` or React/Next.js: enforce strict boundary parsing, discriminated unions, Server Component defaults, parallel `Promise.all` fetching (zero waterfalls), and zero barrel imports.
   - When editing Python/FastAPI/Django, Odoo ERP, Go, Rust, or SQL migrations: enforce the active stack guardrails from `.agents/skills/emad-setup/references/stack-profiles.md`.
4. **UI/UX Craft Discipline (`emad-01-design/references/ui-craft.md`):**
   - When implementing frontend views: follow the chosen Surface Mode, implement all 8 interactive states (skeleton loading, empty, populated, in-flight disabled, inline field error, network retry, permission state, keyboard focus), and avoid nested box-in-box clutter.
5. **Zero Fake Implementation:**
   - Never leave `TODO`, `FIXME`, placeholder handlers, hardcoded fake responses, silent `catch {}` blocks, or UI buttons disconnected from real backend/state actions.
6. **Check Off Cards Honestly:**
   - Flip `- [ ] T-NN` to `- [x] T-NN` in `02-task-cards.md` only after the slice's code and verification check both pass.

---

## Step 4 — Run the Automated Post-Code Guard, Verification, Review & Pre-Push Chain

Immediately after implementing the slices — **in the same turn, without waiting for a user prompt** — execute all 7 gates in order:

### Gate 1 — Production, Multi-Stack, DB Safety & Comment Hygiene Guard (`emad-clean-code-guard`)
- Read `.agents/skills/emad-clean-code-guard/SKILL.md`.
- Audit the production diff for SOLID, DRY, KISS, security vulnerabilities, error handling, stack-specific footguns (async blocking, ORM N+1, RSC waterfalls, missing DB migration rollback/indexes), and comment hygiene (delete phase-narrating comments and dead workarounds; keep only non-obvious `WHY` comments).
- Fix all defects immediately in the code.

### Gate 2 — Ponytail Anti-Bloat Review & Debt Ledger (`emad-ponytail`)
- Read `.agents/skills/emad-ponytail/SKILL.md` (`ponytail-review` and `ponytail-debt` sections).
- Scan the diff for `delete:`, `stdlib:`, `native:`, `yagni:`, and `shrink:` opportunities. Apply the simplifications directly so the diff gets shorter and cleaner.
- Harvest any `ponytail: <ceiling>, <upgrade path>` comments into `03-execution-log.md`.

### Gate 3 — Test Quality Guard (`emad-test-guard`)
- Read `.agents/skills/emad-test-guard/SKILL.md`.
- Audit all new/modified tests for tautological mocks, implementation-coupled assertions, flakiness, and test bloat. Fix any weak tests and rerun.

### Gate 4 — Automated Project Lifecycle Verification (`emad-verification`)
- Read `.agents/skills/emad-verification/SKILL.md` (Mode 2: Automatic Execute).
- **Step 4a — Project Verifier Lifecycle Sync:**
  - Create or update `.agents/skills/emad-verify-<app>/SKILL.md` so the project's verification skill includes the new/modified feature journeys, CLI commands, API routes, Odoo modules, DB migrations, or UI flows.
- **Step 4b — Execute V1 to V5 & Capture Numbered Evidence:**
  - Create `emad-project/<NNN-slug>/verification/<NN>-<ac-slug>/` for each acceptance criterion.
  - Execute:
    - **Evidence is produced only by `tools/evidence.py`** (`.agents/skills/emad-verification/references/evidence-protocol.md`): `evidence.py run` for commands, `evidence.py screenshot`/Playwright + `attach` for screens, and `evidence.py snapshot --label before/after` for database records. Hand-written or edited logs fail validation, and so does evidence from older code.
    - **V1 (Static):** Run `build`, `typecheck`, and `lint` from `PROJECT.md`.
    - **V2 (Seam Tests):** Run the new/updated tests with the run command `test_map.py for` printed, plus the existing tests covering the change (`python3 tools/test_map.py affected` lists them with the project's own commands), all through `evidence.py run`. List every test in `03-verification-report.md` `## Tests Added or Updated` (`| AC | Type | Test file | Action |`, Action = created / updated / reused). The validator fails a V2+ PASS with no listed project test, or a test file in a location the project runner does not discover.
    - **V3 against the running dev app:** web: `evidence.py screenshot --dir <d> --url <devloop url>`. Electron/Chromium desktop: `evidence.py screenshot --dir <d> --cdp <port> [--match <window>]` plus a state readback `evidence.py run --dir <d> -- "python3 tools/cdp.py eval '<js returning visible state>' --port <port>"`. The project's own E2E suite (for example Playwright `_electron`) is still the permanent test, so add or extend it at the TEST-MAP location.
    - **V3 (Live Surface, E2E & Visual Loop Feedback):** Run `.agents/skills/emad-verify-<app>/SKILL.md` and `emad-live-testing` (mandatory for every UI/interface modification) across the full E2E user journey. Execute the bounded 2-pass **Visual Loop Feedback** (`Capture -> Inspect via read_file -> Fix -> Re-verify`), save `run.log`, real `screenshot.png`, `playwright-report.json`, and `db-proof.json` / `state-proof.txt` inside `verification/<NN>-<ac-slug>/`, record `## Visual Loop Feedback` in `03-verification-report.md`, and enforce `python3 tools/visual_e2e_gate.py verify emad-project/<NNN-slug>`.
    - **V4 (Adversarial & Blast Radius):** For `R3`/`R4` ACs or shared-code diffs, run `emad-interrogate` and baseline regression checks.
    - **V5 (Formal Verification & Statechart):** For `R4` ACs, run `emad-formal-verification`, proving failure on a broken variant before passing on head.
  - If any verification level fails: first `python3 tools/memory.py recall --error-file <that run.log>` (an `EXACT ERROR MATCH` gives the known fix), then fix the root cause in code, rerun Gate 1–4 for the affected files, and record the lesson with `python3 tools/memory.py add --type lesson ... --error-file <run.log>`. If the tool prints `PROMOTE REQUIRED`, promote it to a Constitution rule or an automated check before finishing.

### Gate 5 — Two-Axis Diff Review (`emad-code-review`)
- Read `.agents/skills/emad-code-review/SKILL.md`.
- Audit the diff along **Axis 1: Coding Standards** and **Axis 2: Confirmed Spec (`<NNN>-<slug>-design.md` & `02-architecture.md`)** using `emad-caveman` terse `file:L<line>: <severity>: <problem>. <fix>.` format.
- Fix all blocking findings immediately and rerun affected verification checks.

### Gate 6 — Zero-Trust Adversarial Product Readiness Audit (`emad-review`)
- Read `.agents/skills/emad-review/SKILL.md` and `references/user-audit-prompt.md`.
- Trace every major workflow end-to-end (`UI → Handler → State → API → Service → Domain → DB → UI`), verify implicit requirements and failure paths, and scan for hidden incompleteness (`TODO`, `FIXME`, `HACK`, `placeholder`, `mock`, unreachable routes, unused services, silent catches).
- Write the unified `03-verification-report.md` and run `python3 tools/validate_feature.py emad-project/<NNN-slug>`, fixing any reported issue until it prints `PASS`.
- Update `emad-project/CODEBASE-MAP.md` and `emad-project/INDEX.md` with the final status and `Required → Achieved` verification summary.

### Gate 7 — Pre-Push Security, Git Hygiene & Mandatory Human Push Gate (`safe-push`)
1. **Merge/Rebase Conflict Check (`resolving-merge-conflicts`):** Inspect `git status`. If a merge or rebase conflict exists, inspect both commit histories to understand each side's intent, resolve every hunk cleanly without inventing behavior (never `--abort`), and rerun Gate 1–4 checks.
2. **CI-Order Green Check:** Confirm `lint`, `typecheck`, `build`, and `test` commands (matching `.github/workflows/*.yml`, `.gitlab-ci.yml`, and `PROJECT.md`) are 100% green on the working tree. Never use `--no-verify` or suppress errors with `@ts-ignore` / `# type: ignore`.
3. **Security Gate (code, not a checklist):**
   - `python3 tools/emad.py finish <NNN-slug>` runs `tools/security_gate.py` as evidence (`verification/00-security/`). It runs the built-in secret scanner (cloud keys, private keys, tokens, DB URLs with passwords, Supabase `service_role` JWTs, committed `.env`), the Supabase RLS scanner (tables without RLS, `using (true)` write policies, service_role in client code, secrets with public env prefixes), the Nginx scanner (weak TLS, missing security headers, autoindex, wildcard CORS), and, when installed, `gitleaks`, `semgrep`, `osv-scanner`, `npm audit`, and `pip-audit`. Tools that are not installed are reported as coverage gaps, never as passes.
   - Also review the diff by hand for logic flaws scanners miss: missing authorization on new routes/server actions, IDOR (object IDs not scoped to the user/tenant), SQL/command injection, unsafe `dangerouslySetInnerHTML`, and SSRF in URL fetchers.
   - Any critical/high finding: **STOP**, fix it (or record an owner-approved allowlist line with a reason in `.emad-security-allow`), and rerun. The git pre-push hook runs the same gate on the pushed diff.
4. **Finish Gate & Owner Proof (mandatory):**
   - `python3 tools/evidence.py owner-proof emad-project/<NNN-slug>` drafts `04-owner-proof.md` from the manifests (screenshots, record diffs, command results). Rewrite every `<...>` line in plain English for a non-developer, open and inspect every screenshot it embeds, and set `Status: READY`.
   - Run `python3 tools/emad.py finish <NNN-slug>`. It checks the security gate, plan, report, evidence integrity, evidence freshness against the current code, the owner proof, and memory. Fix every FAIL until it prints `READY`. Never present work as done before that.
   - Show the owner `04-owner-proof.md` (inline: what changed, the screenshot, the record before/after, how to check it themselves, what was not verified).
5. **Commit Preparation & Human Push Confirmation Gate (CRITICAL):**
   - Prepare a concise Conventional Commit message following `emad-caveman` (`caveman-commit` format, `<= 50` char subject).
   - Stop the timesheet span via `python3 tools/timesheet.py stop <span_id>`.
   - **NEVER run `git push` automatically.** Even when all checks are 100% green, a human MUST explicitly authorize pushing to GitHub. Present the Pre-Push Readiness Summary, target branch, and proposed commit message, and ask the user: **"All verification and pre-push checks are green. Say 'Okay, push' to push to GitHub."** Execute `git push` only after receiving the user's explicit confirmation.

---

## Step 5 — Final Output Contract

Conclude your response with these concise sections (followed by the standard `## Summary` block):
1. **Implemented** — Delivered behavior and files modified.
2. **Requirement Traceability & Verification Levels** — `AC-NN → Modules → Required/Achieved Level → Evidence Path`.
3. **Connections & Lifecycle Verifier** — End-to-end paths verified and `.agents/skills/emad-verify-<app>/SKILL.md` status.
4. **Guard, Security & Ponytail Anti-Bloat Summary** — Issues fixed, secret/OWASP scan status, and net bloat removed.
5. **Tests & Commands Executed** — Exact commands and exit codes.
6. **Remaining Issues** — Genuine environment blockers or `None`.
7. **Owner Proof** — Path to `04-owner-proof.md` plus its key lines inline (screenshot, record before/after), and the `tools/emad.py finish` result (`READY`).
8. **Final Product Readiness & GitHub Push Gate** — Readiness verdict (`PRODUCTION READY`, `READY FOR REVIEW`, `FUNCTIONALLY COMPLETE WITH KNOWN LIMITATIONS`, or `NOT READY`) plus the proposed commit message awaiting human **"Okay, push"** confirmation.

## Emad output and next step

**Primary Stage 03 — End-to-End Implementation, Guards, Auto-Verification, Audit & Human-Gated Push.** Output: Connected code, 03-execution-log.md, 03-verification-report.md, verification/NNN-* evidence, and pre-push gate awaiting human "Okay, push".

- **On pass:** After implementing all slices, automatically execute `emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification` (including `emad-live-testing` and `emad-interrogate`), `emad-code-review`, `emad-review`, and the Pre-Push Security Gate in the same run, then pause and wait for the human to say "Okay, push" before running `git push` to GitHub.
- **On gap/fail:** If any gate, secret scan, or verification check fails, fix the root cause inside `emad-03-action` and rerun affected checks; never push to GitHub without explicit human approval.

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
