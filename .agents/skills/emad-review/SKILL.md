---
name: emad-review
description: "Final independent zero-trust product readiness auditor (merged adversarial-review & system-integrator). Traces UI, API, domain, persistence, failure paths, and verification artifacts on disk against the confirmed design, recomputes Achieved >= Required verification levels, and issues the release verdict."
---

# Emad Review — Zero-Trust Adversarial Product & System Integration Auditor

## Automatic Helper Routing

Load `.agents/skills/emad-principles/references/automatic-delegation.md` and `timesheet.md` only when coordinating helpers or recording time. This skill runs automatically as Gate 6 of `emad-03-action` and every code-changing playbook.

## Zero-Trust Audit Posture (Merged `adversarial-review` & `system-integrator`)

Assume another agent implemented the code. Do **NOT** trust completed checkboxes, comments, claims of completion, passing unit tests, or file existence alone. Your job is to independently determine whether the **actual repository** implements the **confirmed product vision** completely and works end-to-end when run as a real user.

1. **Load the Source of Truth:**
   - Read `01-interview-decisions.md`, `<NNN>-<slug>-design.md`, `02-architecture.md`, `02-verification-plan.md`, `02-task-cards.md`, `03-execution-log.md`, and `03-verification-report.md`.
   - Read `references/review-matrix.md` and `../emad-03-action/references/user-audit-prompt.md`.
2. **Audit Verification Evidence on Disk (`emad-verification` Mode 3):**
   - Run `python3 tools/evidence.py verify emad-project/<NNN-slug> --fresh` first. It fails hand-written, edited, or stale evidence.
   - For every `AC-NN`, open the listed evidence paths under `emad-project/<NNN-slug>/verification/<NN>-<ac-slug>/`.
   - Rerun the fastest decisive verification command and run `python3 tools/validate_feature.py emad-project/<NNN-slug>` (which enforces `tools/visual_e2e_gate.py` for UI/interface features and `tools/reverse_gate.py` for reverse cases). For any UI/interface AC, inspect the actual `screenshot.png` via `read_file` and verify `## Visual Loop Feedback` is recorded cleanly.
   - Fail any AC whose evidence file is missing, stale against the current git head, backed by a mock/proxy instead of the real surface, or where `Achieved < Required` without a user waiver in `02-verification-plan.md`.
   - Confirm that `.agents/skills/emad-verify-<app>/SKILL.md` was updated to reflect any new routes, commands, or user flows introduced by the feature.
3. **Trace Real End-to-End Execution Paths:**
   - For every major user workflow, open and inspect the actual code across every hop:
     `User Action → Frontend Component → Event Handler → Client State → API/RPC Request → Controller → Auth/Validation → Application Service → Domain Logic → Database/Queue/External Service → Result → State Update → UI Output`.
   - Classify each requirement in the Traceability Matrix strictly as: `PASS`, `PARTIAL`, `BROKEN`, `MISSING`, `DISCONNECTED`, or `UNVERIFIED`. Never mark `PASS` merely because a similarly named file or function exists.
4. **Adversarial & Implicit Requirement Audit:**
   - Actively hunt for disconnected components: UI controls with no handler, APIs with no caller, services never invoked, workers never triggered, state written but never read back, schema/code mismatches, and missing implicit requirements (ownership, initialization, loading/empty/error states, retry/idempotency, deletion/cleanup).
5. **Failure-Path & Data-Flow Audit:**
   - Verify behavior under invalid inputs, missing records, duplicate requests, external API/DB timeouts, page refresh/restart, and unauthorized access.
   - Confirm field names, types, IDs, enums, and status transitions stay consistent from creation → validation → persistence → retrieval → UI rendering.
6. **Hunt Implementation Smells (Zero-Fake Scan):**
   - Search affected and neighboring files for `TODO`, `FIXME`, `HACK`, `TEMP`, `MOCK`, `PLACEHOLDER`, `NOT_IMPLEMENTED`, `stub`, `hardcoded`, `fake`, `dummy`, empty functions, silent `catch` blocks, and commented-out code.
   - Classify every finding by severity: `P0 (Product Blocker)`, `P1 (Critical)`, `P2 (Major)`, `P3 (Minor)`, or `P4 (Improvement)`.
7. **Repair First, Then Issue Final Verdict:**
   - Any `P0`, `P1`, or `P2` finding, or any AC not at `PASS`, must be returned immediately to `emad-03-action` to fix and re-verify in the same run.
   - Record the final audit table and readiness verdict (`PRODUCTION READY`, `READY FOR REVIEW`, `FUNCTIONALLY COMPLETE WITH KNOWN LIMITATIONS`, or `NOT READY`) in `03-verification-report.md`.
   - Update `emad-project/CODEBASE-MAP.md` and `emad-project/INDEX.md` to reflect the completed feature state, and proceed to Gate 7 (Pre-Push Security & Human Push Approval Gate).

## Emad output and next step

**Integrated Helper — Zero-Trust Adversarial Product & System Integration Audit.** Output: End-to-end execution path trace, zero-fake scan, recomputed AC verification levels, and final readiness verdict.

- **On pass:** When all ACs meet `Achieved >= Required` with verified disk evidence and zero blocking defects, update `INDEX.md` and `CODEBASE-MAP.md`, run the Pre-Push Readiness Check, and present the final report awaiting human "Okay, push" confirmation.
- **On gap/fail:** If any AC lacks evidence or wiring is incomplete, return scoped findings to `emad-03-action` for immediate repair.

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
