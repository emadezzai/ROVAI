# Automatic Helper Delegation Policy

This policy applies inside `emad-01-design`, `emad-02-plan`, `emad-03-action`, and `emad-playbooks`. The user interacts ONLY with the three primary stages (`emad-01-design`, `emad-02-plan`, `emad-03-action` — or unprefixed requests routed via `emad-ask`). Every helper skill is invoked automatically by its owning stage within the same run: read the helper's `SKILL.md`, execute its procedure, record its evidence in the canonical stage file, and return control to the owning stage.

## Automatic Routing Table

| Stage / Condition | Automatically Invoked Skill(s) | Output & Return Contract |
|---|---|---|
| **Any stage start**: `emad-project/PROJECT.md` missing | `emad-setup` | Detect stack profiles (`stack-profiles.md`), verify commands, generate `PROJECT.md`, `CODEBASE-MAP.md`, `INDEX.md`, project verifier, and optional human setup wizard (`wizard-template.sh`), then resume the stage. |
| **All stages**: Token efficiency & subagent compression | `emad-caveman` | Enforce terse English prose, zero AI slop, `cavecrew` compressed subagent outputs, and clean commit/review formatting. |
| **Plan & Action**: Code generation & anti-bloat | `emad-ponytail` | Enforce YAGNI -> existing helper -> stdlib -> native -> minimum complete diff, run `ponytail-review` diff bloat cuts, and track `ponytail:` debt. |
| **Design, Plan & Action (UI Surfaces)**: Frontend & UI/UX craft | `emad-01-design/references/ui-craft.md` | Apply `impeccable` surface modes, `image-to-code` visual reference extraction, hero minimalism, anti-nested-box layout, and the 8-state interactive/accessibility matrix. |
| **All stages**: Unfamiliar subsystem or runtime flow | `emad-how` | Produce code-grounded `file:line` explanation and progressive diagrams; reuse in stage artifact. |
| **All stages**: Historical rationale or existing constraints | `emad-why` | Extract `Preserve / Change / Avoid / Risk` constraints from git/issues/docs before modifying code. |
| **All stages**: Video input (URL, local file, Loom, screen recording) | `emad-watch` | Extract transcript & visual keyframes, present detailed content breakdown, and **pause for human confirmation before any editing**. |
| **Design**: Prompt sharpening, goal restatement & interview | `emad-grilling`, `emad-domain-modeling` | Restate goal, sharpen vague requests, run dependency-ordered decision rounds, and record `D-01`..`D-NN`, glossary, and ADRs in `01-interview-decisions.md`. |
| **Design**: Empirical question answerable by code | `emad-playbooks` (`prototype`) | Run a fast experiment to settle facts; ask the user only genuine product/preference decisions. |
| **Plan**: Cross-boundary interface, DB migration & module design | `emad-architect`, `emad-codebase-design`, `emad-arena` | Write caller usage sketch first, compare 2+ structurally distinct candidates, choose deep module seams, define Database & Migration Safety Contracts, and synthesize into `02-architecture.md`. |
| **Plan**: Verification planning per AC | `emad-verification` (Plan Mode) | Map every `AC-NN` (`R0`–`R4`) to required level (`V1`–`V5`) and driver in `02-verification-plan.md`, and validate with `validate_feature.py --plan-only`. |
| **Action**: Vertical slice implementation & defect fixes | `emad-tdd`, `emad-typescript-best-practices`, `emad-swarm` | Implement slices test-first (feature TDD or failing-first regression TDD), apply stack-specific & strict `.ts`/`.tsx`/React/Next.js rules, and fan out independent shards when needed. |
| **Action (Post-Code Gate 1)**: Production, multi-stack, DB & comment guard | `emad-clean-code-guard` | Audit and fix SOLID, DRY, KISS, security, stack-specific footguns, DB migration safety, error handling, and comment/workaround hygiene on the production diff. |
| **Action (Post-Code Gate 2)**: Anti-bloat diff review | `emad-ponytail` (`ponytail-review` & `ponytail-debt`) | Cut over-engineering, speculative abstractions, unused wrappers, and reinvented stdlib code; log net lines saved. |
| **Action (Post-Code Gate 3)**: Test suite guard | `emad-test-guard` | Audit and fix changed tests to eliminate tautological mocks, brittle selectors, and test bloat. |
| **Action (Post-Code Gate 4)**: Automated Lifecycle Verification | `emad-verification` + `emad-live-testing` + `emad-interrogate` + `emad-formal-verification` | Automatically create/update `.agents/skills/emad-verify-<app>/SKILL.md`, run V1–V5 checks (including Odoo/Web/API/DB drivers), capture screenshots/DB proofs in `verification/01-ac01-.../`, and write `03-verification-report.md`. |
| **Action (Post-Code Gate 5)**: Two-axis diff review | `emad-code-review` | Review diff against Coding Standards and Confirmed Spec using terse `file:L<line>` findings; fix all blocking issues. |
| **Action (Post-Code Gate 6)**: Zero-trust adversarial readiness audit | `emad-review` | Trace full runtime execution paths (`UI → API → Domain → DB → UI`), hunt zero-fake/orphan/placeholder smells, recompute `Achieved >= Required` per AC from disk artifacts, run `validate_feature.py`, and update `CODEBASE-MAP.md` & `INDEX.md`. |
| **Action (Post-Code Gate 7)**: Pre-push security & human push gate | `emad-03-action` (`safe-push` Gate) | Resolve any git merge/rebase conflicts, run CI-order checks (lint/typecheck/build/test), scan diff for leaked secrets & OWASP flaws, prepare the commit, and **pause for explicit human "Okay, push" approval before `git push` to GitHub**. |

## Canonical Stage Artifacts (Zero Duplicate Files)

To eliminate duplicate architecture files, redundant reports, and token waste, every feature folder `emad-project/<NNN-slug>/` uses ONLY these canonical English files:
1. **Design (`emad-01-design`)**:
   - `01-interview-decisions.md`: Decision ledger (`D-00`..`D-NN`), domain glossary, and ADRs.
   - `<NNN>-<slug>-design.md`: Product scope, user journeys, UI surface mode & 8-state matrix, business rules, and Acceptance Criteria (`AC-01`..`AC-NN` with Risk Classes `R0`–`R4`).
2. **Plan (`emad-02-plan`)**:
   - `02-architecture.md`: Unified system architecture, caller usage sketches, module boundaries, test seams, API/RPC/data contracts, and Database & Migration Safety Contracts.
   - `02-verification-plan.md`: Per-AC verification matrix (`AC | Risk | Required | Method | Driver | Evidence`), side gates, and waivers.
   - `02-task-cards.md`: Dependency-ordered vertical-slice task cards (`T-01`..`T-NN`) with concrete file/symbol targets and `Verify: Vn`.
3. **Action (`emad-03-action`)**:
   - `03-execution-log.md`: Requirement traceability matrix, slice statuses (`PENDING` / `IN_PROGRESS` / `DONE` / `BLOCKED`), principles applied, and Ponytail bloat cuts.
   - `03-verification-report.md`: Unified verification, guard, ponytail, live-test, code-review, pre-push security check, and final product audit report.
   - `verification/<NN>-<ac-slug>/`: Isolated numbered evidence directories containing `run.log`, `screenshot.png`, `playwright-report.json` for UI checks, and `db-proof.json` when persistence is checked.

## Parallel Execution & Ownership Discipline

- **Parallel by default:** Spawn parallel subagents (using `emad-caveman` `cavecrew` output compression) for independent subsystem research, independent slice implementation, and parallel verification lanes.
- **No recursive loops:** Maintain an invocation stack; a helper returns its output to its calling orchestrator and never restarts a parent workflow.
- **Single consolidated summary:** Only the active top-level orchestrator emits the final `## Summary` block to the user.
