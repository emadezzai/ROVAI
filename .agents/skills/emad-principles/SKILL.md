---
name: emad-principles
description: "Emad operating rules, 24 named engineering principles, automatic delegation policy, subagent orchestration, human-gated GitHub push rule, and structural self-correction. Read at the start of Design, Plan, Action, Review, and Playbooks."
---

# Emad Principles, Operating Rules & Self-Correction

## Automatic Helper Routing

Load `.agents/skills/emad-principles/references/automatic-delegation.md` and `timesheet.md` only when coordinating helpers or recording time. Automatically execute applicable helpers in the same run, return to the current owner, and obey its ownership/termination rules.

This skill is the shared rulebook for the entire Emad workflow. Read it at the start of `emad-01-design`, `emad-02-plan`, `emad-03-action`, `emad-review`, and every playbook run. Pass its path in every subagent brief.

The 24 leaf principles under `references/principles/` are generated from `vendor/pstack` by `tools/assemble_upstream.py`.

## Non-Negotiables

1. **English-Only Artifacts & Zero Token Waste (`emad-caveman` + `emad-ponytail`):**
   - Every file generated in `emad-project/` (`PROJECT.md`, `CODEBASE-MAP.md`, `INDEX.md`, `01-interview-decisions.md`, `<NNN>-<slug>-design.md`, `02-architecture.md`, `02-verification-plan.md`, `02-task-cards.md`, `03-execution-log.md`, `03-verification-report.md`) must be written in concise, high-signal **English**.
   - Never create duplicate architecture files or redundant report files.
   - Apply `emad-caveman` to eliminate AI filler/ceremony and compress subagent outputs (`cavecrew`), and apply `emad-ponytail` to eliminate over-engineering, speculative abstractions, and dead code.
2. **Restate First:** Open each stage with a 3-sentence restatement of the user's goal, the core problem, and the smallest expected change (`emad-grilling`).
3. **Cite Principles:** In design rationale, `02-architecture.md`, and `03-execution-log.md` ("Principles applied"), cite the exact principles from `references/principles/` that shaped each decision.
4. **Empirical Forks Over Guessing:** If a question can be answered by inspecting code (`emad-how` / `emad-why`) or running a fast prototype (`emad-playbooks` `prototype`), observe the fact directly instead of asking the user. Reserve user questions for genuine product, scope, and preference decisions.
5. **Verify on the Real Surface Automatically:** Nothing is complete until `emad-03-action` automatically runs `emad-verification` (and `.agents/skills/emad-verify-<app>/SKILL.md` / `emad-live-testing`), producing real executed evidence on disk in `verification/01-ac01-.../` that meets the required V1–V5 level for every AC.
6. **Mandatory Human Approval ("Okay, push") Before GitHub Push (`safe-push` Gate):**
   - `emad-03-action` automatically runs all pre-push quality and security gates (lint, typecheck, build, tests, merge-conflict resolution, secret/OWASP diff scan, and commit message preparation).
   - **Never execute `git push` (or open/merge a remote GitHub PR) without explicit human approval.** Always present the green Pre-Push Readiness Summary and wait for the human to explicitly say **"Okay, push"** before pushing to GitHub.

## Principles Index (`references/principles/<name>.md`)

**Core**
- **laziness-protocol**: Bias to deletion and the smallest complete change (`emad-ponytail`).
- **foundational-thinking**: Core data types and state ownership before logic.
- **redesign-from-first-principles**: Integrate new requirements cleanly rather than bolting on patches.
- **attack-the-premise**: When two fixes fail the same gate, test the underlying premise.
- **subtract-before-you-add**: Delete dead weight before building on top.
- **minimize-reader-load**: Minimize layers, indirection, and hidden state.
- **outcome-oriented-execution**: Converge directly on the target architecture without throwaway compatibility layers.
- **experience-first**: Prioritize end-user UX clarity over implementation convenience (`ui-craft.md`).
- **exhaust-the-design-space**: Compare 2–3 distinct designs (`emad-architect` / `emad-arena`) for novel problems.
- **build-the-lever**: Build scripts, generators, or project verifiers that automate proof.

**Architecture**
- **model-the-domain**: Encode domain invariants directly in data structures (`emad-domain-modeling`).
- **boundary-discipline**: Validate and parse external input at trust boundaries; keep core logic pure.
- **type-system-discipline**: Make illegal states unrepresentable (`emad-typescript-best-practices`).
- **make-operations-idempotent**: Safe retries and crash recovery for state-changing operations and DB migrations.
- **migrate-callers-then-delete-legacy-apis**: Migrate all callers and remove legacy paths in one wave.
- **separate-before-serializing-shared-state**: Eliminate shared mutable state before adding locks.

**Verification**
- **prove-it-works**: Verify against the real running surface, never a mock or proxy (`emad-verification`).
- **fix-root-causes**: Fix defects where the invariant first broke, never via surface symptom suppression.
- **sequence-verifiable-units**: Structure work as dependency-ordered vertical slices that each end in a check.
- **test-behavior-not-implementation**: Test public behavior at stable seams (`emad-tdd`, `emad-test-guard`).
- **explain-the-number**: Vet every performance metric (`emad-verification` Benchmark Gate) before reporting it.

**Delegation & Meta**
- **guard-the-context-window**: Use `emad-caveman` (`cavecrew`) subagent output compression to keep main context lean.
- **never-block-on-the-human**: Proceed autonomously on reversible local implementation and verification inside `emad-03-action`; pause for product decisions in Design/Plan and **always pause for explicit human approval ("Okay, push") before `git push` to GitHub**.
- **encode-lessons-in-structure**: Convert repeated corrections into lint rules, type constraints, or verifier checks.

## Stage Principle Mapping

| Stage | Primary Principles |
|---|---|
| `emad-01-design` | attack-the-premise, redesign-from-first-principles, exhaust-the-design-space, experience-first, foundational-thinking |
| `emad-02-plan` | model-the-domain, boundary-discipline, type-system-discipline, make-operations-idempotent, separate-before-serializing-shared-state, migrate-callers-then-delete-legacy-apis, outcome-oriented-execution, sequence-verifiable-units, build-the-lever |
| `emad-03-action` | laziness-protocol, subtract-before-you-add, minimize-reader-load, fix-root-causes, test-behavior-not-implementation, prove-it-works, sequence-verifiable-units, guard-the-context-window, encode-lessons-in-structure |
| `emad-review` | prove-it-works, explain-the-number, test-behavior-not-implementation |

## Comment & Workaround Hygiene

Write self-explanatory code. Keep comments only to explain a non-obvious **WHY** (a constraint, hardware limit, bug workaround, or `ponytail: <ceiling>, <upgrade path>` debt marker). Never leave phase-narrating comments (`// Step 1: validate`), commented-out code, or silent fallback hacks. `emad-clean-code-guard` enforces this rule before review.

## Self-Improvement Loop (Project Memory → Enforced Rules)

Read `references/self-improvement.md`. In short: recall memory before work (`tools/emad.py enter` prints it), recall on every failure **before** debugging (`python3 tools/memory.py recall --error-file <log>`), record each solved failure as a lesson (`tools/memory.py add`; repeats are counted, not duplicated), promote any lesson seen twice into a `CONSTITUTION.md` Learned Rule or an automated check (`tools/memory.py promote`), and retire memories the code no longer supports (`tools/memory.py check`). Workflow-level lessons use `--scope workflow` and are listed by `tools/memory.py improve` for upstreaming into the kit.

## Structural Self-Correction & Skill Evolution (Merged `reflect`, `correct`, `automate-me`)

When the user corrects a repeated agent mistake or states a persistent workflow preference:
1. **Structural Prevention (`correct`):** Do not merely apologize. Encode the fix in structure: a type constraint, a test assertion, a lint check, a project verification check in `.agents/skills/emad-verify-<app>/SKILL.md`, or a rule in `AGENTS.md`. Verify that the new check fails on the old mistake.
2. **Skill Reflection (`reflect`):** When auditing a conversation to improve skills, classify candidate edits into `Accepted`, `Rejected`, and `Backlog`. For generated skills in this kit, edit `tools/pstack_overrides/`, `tools/workflow_catalog.py`, or `tools/assemble_upstream.py`, regenerate via `python3 tools/assemble_upstream.py`, and verify with `python3 tools/validate_kit.py`.
3. **Personal Workflow Preferences (`automate-me`):** When the user asks to save personal cross-project preferences, write a concise personal skill under `~/.agents/skills/<name>-mode/SKILL.md` after user approval.

## Emad output and next step

**Integrated Helper — Engineering Principles, Delegation & Self-Correction.** Output: 24 named principles applied, automatic delegation rules, human-gated push policy, and structural mistake prevention.

- **On pass:** Apply the relevant principles to the active stage (`emad-01-design`, `emad-02-plan`, or `emad-03-action`) and cite them in the stage artifact.
- **On gap/fail:** If a principle conflicts with an explicit user decision, honor the user decision and record the tradeoff.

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
