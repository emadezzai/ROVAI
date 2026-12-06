# Emad Skills Guide & Workflow Architecture

This guide documents all **29 unified skills** in `.agents/skills/` and how they connect automatically under the **three primary user-facing orchestrators**: `emad-01-design`, `emad-02-plan`, and `emad-03-action`.

---

## 1. How the Workflow Operates

- **Three Primary Skills Only:** You only ever need to run `emad-01-design`, `emad-02-plan`, or `emad-03-action` (or provide a plain prompt that `emad-ask` routes automatically).
- **Zero 1-Line Placeholders:** Every skill in `.agents/skills/` is a substantive, multi-section engineering skill. Former 1-line wrappers (`grill-me`, `grill-with-docs`, `implement`, `bro`), split pairs (`create-*`/`maintain-*`), and overlapping fragments have been merged into their canonical owners.
- **Built-in Anti-Bloat & Token Efficiency:**
  - `emad-ponytail` enforces lean senior-developer implementation (`YAGNI → codebase helper → stdlib → native → minimum complete diff`), runs diff bloat reviews (`delete:`, `stdlib:`, `native:`, `yagni:`, `shrink:`), and tracks `ponytail:` shortcuts.
  - `emad-caveman` enforces terse, high-signal English across all artifacts, compresses subagent responses (`cavecrew`), formats reviews/commits cleanly, and strips AI slop.
- **Automated Lifecycle Verification & Human-Gated GitHub Push:** `emad-verification` automatically creates, maintains, and runs the project's verification skill (`.agents/skills/emad-verify-<app>/SKILL.md`) across `emad-setup`, `emad-02-plan`, and `emad-03-action` (supporting Web/Next.js, API/Python/Go/Rust, Relational DB migrations, and Odoo ERP `verify-odoo`) without requiring manual user invocation after code changes. At the end of `emad-03-action`, the Pre-Push Security & Secret Scan Gate runs automatically and **always pauses for explicit human approval ("Okay, push") before executing `git push` to GitHub**.
- **Micro Lane:** `tools/emad.py route` marks explicitly tiny safe edits with `micro_track: true` (and suppresses `fix_track`); `emad-03-action` runs the boundary-checked fast lane and expands to the full gates if the real diff crosses the micro boundary.
- **Lazy References:** Entry contracts load first; delegation, ownership, and timing references are read only when the current step needs them, reducing context cost on small tasks.
- **Release & Observe:** After human-approved merge, `emad-playbooks/playbooks/shipping.md` covers changelog/versioning, release preparation, deploy/rollback approval gates, bounded production observation, and incident feedback into `tools/memory.py`.
- **Concurrent Worktrees:** Parallel feature worktrees update only their own feature folders; shared `INDEX.md` and `CODEBASE-MAP.md` are merge-owned files updated during integration to avoid concurrent-write conflicts.

---

## 2. Canonical Non-Duplicative File Layout

Every feature folder `emad-project/<NNN-slug>/` produces a strict, non-duplicative set of English files:

| Stage | Canonical File(s) | Purpose |
|---|---|---|
| **Bootstrap** (`emad-setup`) | `emad-project/PROJECT.md`, `CODEBASE-MAP.md`, `INDEX.md`, `.agents/skills/emad-verify-<app>/SKILL.md` | Verified commands, codebase architecture map, feature index, and runnable project verifier |
| **01 Design** (`emad-01-design`) | `01-interview-decisions.md`, `<NNN>-<slug>-design.md` | Restated goal, decision ledger (`D-00`..`D-NN`), glossary, ADRs, user journeys, UI states, and `AC-01`..`AC-NN` with risk classes `R0`–`R4` |
| **02 Plan** (`emad-02-plan`) | `02-architecture.md`, `02-verification-plan.md`, `02-task-cards.md` | Unified architecture + contracts + test seams (`02-architecture.md`), V1–V5 verification matrix (`02-verification-plan.md`), and vertical-slice cards (`02-task-cards.md`) |
| **03 Action** (`emad-03-action`) | `03-execution-log.md`, `03-verification-report.md`, `verification/<NN>-<ac-slug>/` | Traceability log + Ponytail bloat cuts (`03-execution-log.md`), unified verification/guard/review report (`03-verification-report.md`), and real evidence files (`run.log`, `screenshot.png`, `db-proof.json`) |

---

## 3. All 29 Skills: Ownership, Triggers, and Outputs

| Skill | Owner Stage | When It Runs Automatically | Output |
|---|---|---|---|
| `emad-ask` | Entry Router | When the user sends a request without naming a skill | Routes and immediately executes Design, Plan, Action, or Playbook |
| `emad-setup` | Bootstrap | Automatically on first run when `emad-project/PROJECT.md` is missing | Verified `PROJECT.md`, `CODEBASE-MAP.md`, `INDEX.md`, and `.agents/skills/emad-verify-<app>/SKILL.md` |
| `emad-01-design` | **Primary 01** | New feature idea, redesign, or unresolved product requirements | `01-interview-decisions.md` and `<NNN>-<slug>-design.md` |
| `emad-02-plan` | **Primary 02** | After `<NNN>-<slug>-design.md` is confirmed | `02-architecture.md`, `02-verification-plan.md`, and `02-task-cards.md` |
| `emad-03-action` | **Primary 03** | After Plan is validated, or directly for bug fixes and playbooks | Connected implementation, `03-execution-log.md`, `03-verification-report.md`, and `verification/<NN>-*/` |
| `emad-principles` | All Stages | At the start of every stage and subagent brief | 24 engineering principles applied, automatic delegation, and structural mistake prevention |
| `emad-ponytail` | Plan & Action | During architecture design, code generation, and Action Gate 2 | Leanest complete implementation, `ponytail-review` bloat cuts, and `ponytail:` debt tracking |
| `emad-caveman` | All Stages | Across all artifact writing, subagents (`cavecrew`), commits, and reviews | High-signal English prose, ~60% smaller subagent tool outputs, and zero AI filler |
| `emad-grilling` | `emad-01-design` | At the start of Design to restate goal, sharpen prompt, and run decision rounds | 3-sentence restatement, `D-00` sizing, and `D-01`..`D-NN` decision rows |
| `emad-domain-modeling` | `emad-01-design` & `emad-02-plan` | When defining domain terms or recording cross-cutting architectural choices | Domain Glossary and ADRs in `01-interview-decisions.md` or `02-architecture.md` |
| `emad-how` | All Stages | When grounding an unfamiliar subsystem or explaining runtime flows | Code-cited (`file:line`) architectural walkthrough and progressive diagrams |
| `emad-why` | All Stages | When modifying existing behavior whose historical rationale matters | `Preserve / Change / Avoid / Risk` constraints extracted from git/issues/docs |
| `emad-watch` | All Stages / Entry | When a video URL or local video file is provided | Video transcript & scene frame extraction, detailed breakdown, and mandatory human confirmation gate before editing |
| `emad-reverse` | All Stages / Entry | When reversing/deconstructing an app/concept, analyzing binaries/APKs/JS, or auditing security | Scope-gated routing via `vendor/reverse-skill/` + `Evidence -> Finding -> Path` outputs |
| `emad-architect` | `emad-02-plan` | Before any change crossing module or function boundaries | Caller usage sketch, 2+ structurally distinct candidates, red-flag check, and synthesis in `02-architecture.md` |
| `emad-codebase-design` | `emad-02-plan` | When designing module interfaces and choosing test seams | Deep module boundaries and highest reliable test seam in `02-architecture.md` |
| `emad-arena` | `emad-02-plan` & `emad-03-action` | When comparing parallel candidate designs or implementations | Evaluated bakeoff matrix with strongest parts grafted onto the winner |
| `emad-tdd` | `emad-03-action` | During slice implementation and bug-fix reproduction | Red-then-green behavioral tests and failing-first regression tests at agreed seams |
| `emad-typescript-best-practices` | `emad-03-action` | Whenever creating or editing `.ts` or `.tsx` files | Discriminated unions, boundary schema parsing, and passing V1 typecheck |
| `emad-swarm` | `emad-03-action` | When sharding independent implementation or verification lanes across workers | Consolidated `PASS/ISSUES/BLOCKED` shard table |
| `emad-clean-code-guard` | `emad-03-action` (Gate 1) | Immediately after slice implementation | Production code audited and fixed for SOLID, DRY, KISS, security, and comment hygiene |
| `emad-test-guard` | `emad-03-action` (Gate 3) | After production and Ponytail guards pass | Test suite audited and fixed to remove tautological mocks and brittle assertions |
| `emad-verification` | `emad-02-plan` & `emad-03-action` (Gate 4) | In Plan to write `02-verification-plan.md`; in Action to maintain/run `.agents/skills/emad-verify-<app>/SKILL.md` and V1–V5 checks | `02-verification-plan.md`, updated project verifier, `03-verification-report.md`, and `verification/<NN>-*/` |
| `emad-live-testing` | `emad-03-action` (Gate 4 — V3) | Automatically during V3 verification when the app has a browser UI | Real Playwright/browser journeys driven, screenshots visually inspected, and state read back |
| `emad-interrogate` | `emad-03-action` (Gate 4 — V4) | Automatically for R3/R4 ACs and shared-code diffs | Run-proven adversarial findings, baseline regression check, and blast-radius proof |
| `emad-formal-verification` | `emad-02-plan` & `emad-03-action` (Gate 4 — V5) | Automatically for R4 ACs requiring formal property or TLA+ statechart verification | Formal model/statechart verified failing on broken variant and passing on head |
| `emad-code-review` | `emad-03-action` (Gate 5) | After V1–V5 verification passes | Two-axis diff review (Coding Standards + Spec Compliance) in terse `file:L<line>` format |
| `emad-review` | `emad-03-action` (Gate 6) | Final gate of `emad-03-action` before completion | Independent audit of all AC evidence on disk, updated `CODEBASE-MAP.md` & `INDEX.md`, and final readiness verdict |
| `emad-playbooks` | `emad-03-action` / All Stages | Non-feature tasks (23 playbooks: `bug-fix`, `perf-issue`, `refactoring`, `prototype`, `opening-a-pr`, `session-pickup`, etc.) | Executed procedure with full `emad-03-action` verification gates and decision trail |

## Trust Layer Commands (code-enforced; every stage uses them)

| Command | Used by | Purpose |
|---|---|---|
| `python3 tools/emad.py status` | `emad-ask`, `emad-setup` | Foundation checklist (CONSTITUTION, PROJECT, STACK, map, index, memory, verifier, hook) + each feature's stage |
| `python3 tools/emad.py route "<request>"` | `emad-ask` | Stage, `mode`/`micro_track`, `reverse_required`, `external_reference`, `fix_track` (English + Arabic) |
| `python3 tools/route_evals.py` | Kit maintenance / CI | Fixed routing cases with pass rate, latency, and estimated skill-context tokens |
| `python3 tools/emad.py enter <stage> <NNN-slug>` | `emad-01-design`, `emad-02-plan`, `emad-03-action` | Refuses when prerequisites are missing; prints relevant memory and Learned Rules |
| `python3 tools/emad.py finish <NNN-slug>` | `emad-03-action` | Security gate + plan + report + evidence integrity/freshness + owner proof + memory |
| `python3 tools/project_scan.py` | `emad-setup` | `STACK.json` + `ARCHITECTURE-HEALTH.md` (what the project is, what is missing) |
| `python3 tools/evidence.py run/screenshot/snapshot/attach` | `emad-verification`, `emad-03-action` | The only way to produce verification evidence |
| `python3 tools/security_gate.py` | `emad-03-action` Gate 7, pre-push hook | Blocks on critical/high security findings |
| `python3 tools/memory.py recall/add/promote/check` | All stages | Self-improvement: recall on failure, record lessons, promote repeats to rules |
| `python3 tools/new_feature.py --fix <slug>` | `emad-03-action`, `emad-playbooks` | Defect track with the same proof gates as features |
| `python3 tools/test_map.py for <files>` / `affected` | `emad-02-plan`, `emad-03-action`, `emad-verification` | Update the existing test or create one where the project's runner finds it; run the tests that cover the change |
| `python3 tools/devloop.py start` / `restart` / `url` | `emad-setup`, `emad-03-action`, `emad-live-testing` | Live dev mode (hot reload); never package or rebuild installers to verify |
| `python3 tools/evidence.py screenshot --cdp <port>` | `emad-live-testing` | Screenshot the running Electron/Chromium window |
| `python3 tools/agents_setup.py install` / `check` | `emad-setup`, `install.sh` | Same skills in Claude Code, Codex, Devin, Antigravity |

