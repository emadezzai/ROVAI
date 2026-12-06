---
name: emad-playbooks
description: "23 operational playbooks for non-feature work (bug fix with 6-phase tight red-loop diagnosis, perf issue, hillclimb, refactoring, prototype, investigation, runtime/trace forensics, visual parity, eval, skill authoring, PR lifecycle with mandatory human push approval, autonomous runs, session pickup) plus Context Recall, Bespoke Playbook Design, and Decision Trail logging."
---

# Emad Playbooks — Operational Procedures, Deep Bug Diagnosis, Context Recall & Decision Trails

## Automatic Helper Routing

Read `.agents/skills/emad-principles/SKILL.md` first; load `references/automatic-delegation.md` and `timesheet.md` only when coordinating helpers or recording time. Playbooks are automatically invoked by `emad-ask`, `emad-01-design` (`prototype`), `emad-02-plan` (`multi-phase-plan`), and `emad-03-action` (`bug-fix`, `perf-issue`, `refactoring`).

The 23 playbook files in `playbooks/` and helper scripts in `scripts/` are generated from `vendor/pstack` by `tools/assemble_upstream.py`.

## How to Run a Playbook

1. Match the task to the Router table below and read `playbooks/<file>.md`.
2. Restate the goal in 3 sentences (`emad-grilling`), apply `emad-caveman` token efficiency and `emad-ponytail` anti-bloat rules, and follow the playbook steps in order.
3. For code-changing playbooks (`bug-fix`, `perf-issue`, `refactoring`, `hillclimb`), record work in a numbered folder created with `python3 tools/new_feature.py --fix <slug>` for defects (slim design + plan + task card scaffold) or `python3 tools/new_feature.py <kind>-<slug>` otherwise. Pass `python3 tools/emad.py enter action <NNN-slug>` before editing code and `python3 tools/emad.py finish <NNN-slug>` before reporting done. On every failure, run `python3 tools/memory.py recall --error-file <log>` before diagnosing using the canonical English files (`<NNN>-<slug>-design.md`, `02-verification-plan.md`, `03-execution-log.md`, `03-verification-report.md`, and `verification/01-.../`).
4. After any code change, automatically run the `emad-03-action` post-code gate chain (`emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification`, `emad-code-review`, `emad-review`, and Gate 7 Pre-Push Check — **always pausing for explicit human "Okay, push" confirmation before `git push` to GitHub**).

## Playbook Router (23 Procedures)

| Task Type | Playbook File | Integrated Helpers |
|---|---|---|
| Video brief or bug demonstration | Direct Route | `emad-watch` (Extracts frames/transcript, detailed presentation, human confirmation gate) |
| Read-only architecture or lineage question | `playbooks/investigation.md` | `emad-how`, `emad-why` |
| Reported bug or regression | `playbooks/bug-fix.md` | 6-Phase Tight Red-Loop Diagnosis (`diagnosing-bugs`), `emad-tdd`, `emad-verification` |
| Measured performance slowness | `playbooks/perf-issue.md` | `emad-verification` (Benchmark Gate) |
| Iterative metric optimization | `playbooks/hillclimb.md` | Decision Trail TSV logging below |
| Runtime symptom (memory leak, hang, CPU spin) | `playbooks/runtime-forensics.md` | `emad-how` |
| Captured profiler or trace analysis | `playbooks/trace-forensics.md` | `emad-how` |
| New or changed product feature | `playbooks/feature.md` | Routes to `emad-01-design` → `emad-02-plan` → `emad-03-action` |
| Behavior-preserving code restructure | `playbooks/refactoring.md` | `emad-ponytail`, `emad-tdd`, `emad-clean-code-guard` |
| Quick experiment to settle a technical fork | `playbooks/prototype.md` | Used inside `emad-01-design` and `emad-02-plan` |
| Pixel-accurate UI equivalence or style migration | `playbooks/visual-parity.md` | `emad-live-testing`, `ui-craft.md` |
| Authoring or updating a `SKILL.md` | `playbooks/authoring-a-skill.md` | `emad-caveman`, `tools/validate_kit.py` |
| Evaluating skill or prompt behavior | `playbooks/eval.md` | `emad-verification` |
| Driving a PR or stack to merge-ready | `playbooks/babysit.md` | Explicit user approval before any remote push/merge |
| Landing a verified green PR stack, release, deploy, rollback, or production observe | `playbooks/shipping.md` | Explicit user approval before merge/push/tag/deploy/rollback; incident lessons go to `tools/memory.py` |
| Opening a pull request | `playbooks/opening-a-pr.md` | Explicit user approval ("Okay, push") required (`emad-caveman` commit/PR rules) |
| Long unattended autonomous execution | `playbooks/autonomous-run.md` | Decision Trail TSV logging below |
| Multi-day coordinated program | `playbooks/orchestrate.md` | `emad-swarm` |
| Building & merging a queue of independent PRs | `playbooks/autopilot-full.md` | Explicit user approval before any remote push/merge |
| Building a PR queue without auto-merge | `playbooks/autopilot-stack.md` | Explicit user approval before any remote push |
| Resuming an interrupted agent session | `playbooks/session-pickup.md` | Context Recall procedure below |
| Safely pausing in-flight work | `playbooks/pause-safely.md` | Updates `03-execution-log.md` and `INDEX.md` |
| Multi-PR phased program plan | `playbooks/multi-phase-plan.md` | Checked with `scripts/check-plan.mjs` |
| Cleaning up merged git worktrees | `playbooks/worktree-cleanup.md` | Uses `scripts/worktree-audit.sh` |

---

## Merged Operational Capabilities

### 1. Deep 6-Phase Bug Diagnosis Loop (Merged `diagnosing-bugs`)
Applied automatically inside `playbooks/bug-fix.md` and `emad-03-action` for hard bugs and regressions:
- **Redact First:** Replace every credential or token in captured logs/artifacts with `<REDACTED>`.
- **Phase 1 — Build a Tight Red-Capable Feedback Loop:** Before guessing hypotheses, construct a single fast, deterministic command (failing test, curl/CLI script, Playwright repro, or trace replay) that reproduces the exact user symptom and goes red.
- **Phase 2 — Reproduce & Minimise:** Shrink inputs, config, and steps one at a time until every remaining element is load-bearing.
- **Phase 3 — Hypothesise (3–5 Ranked Falsifiable Predictions):** State `"If <X> is the cause, changing <Y> will make the bug disappear."`
- **Phase 4 — Instrument One Variable at a Time:** Tag every temporary probe with `[DEBUG-xxxx]` so cleanup is a single grep.
- **Phase 5 — Failing Regression Test at the True Seam (`emad-tdd`) + Fix:** Turn the minimal repro into a failing test at the real call-site seam, apply the root-cause fix, and watch both the unit seam test and Phase 1 loop go green.
- **Phase 6 — Cleanup & Post-Mortem:** Remove all `[DEBUG-xxxx]` probes, record the confirmed hypothesis in `03-verification-report.md` and the commit message, and run the `emad-03-action` gate chain.

### 2. Context Recall (`recall`)
When reconstructing recent working state across sessions or branches:
- Inspect `emad-project/INDEX.md`, active `03-execution-log.md` files, `git status`, `git diff`, and recent `git log -n 15 --oneline`.
- Synthesize a terse English status brief: (1) Active feature/branch, (2) Completed vs pending slices, (3) Open blockers/decisions, and (4) Immediate next command or stage (`emad-01-design`, `emad-02-plan`, or `emad-03-action`).

### 3. Bespoke Playbook Design (`figure-it-out`)
When a large cross-cutting operational task does not fit any single playbook above:
- Define a machine-checkable completion predicate first (the exact command and exit status that proves the whole effort succeeded).
- Decompose the work into sequential, verifiable phases with explicit invariants, and execute them under `emad-03-action` ownership.

### 4. Reviewable Decision Trail (`show-me-your-work`)
For long autonomous runs, `hillclimb`, or `figure-it-out` executions:
- Maintain a tab-separated log at `emad-project/<NNN-slug>/03-decision-trail.tsv` with columns: `timestamp	step	decision	alternatives_considered	evidence_path	outcome`.
- Reference the TSV path inside `03-execution-log.md`.

## Emad output and next step

**Integrated Helper — Operational Playbooks, 6-Phase Bug Diagnosis, Context Recall & Decision Trails.** Output: Executed non-feature procedure (bug-fix, perf, refactor, prototype, PR, recall, bespoke run).

- **On pass:** Execute the matched playbook procedure, run the required `emad-03-action` quality and verification gates on any code changes, and finish with `emad-review` (waiting for human "Okay, push" before any GitHub push).
- **On gap/fail:** If the request introduces new product behavior rather than a bug fix, refactor, or operational task, route to `emad-01-design`.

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
