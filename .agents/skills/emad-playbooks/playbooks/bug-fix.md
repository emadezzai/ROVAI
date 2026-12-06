### Bug fix

**You own this task. Plan, review, verify.** Delegate investigation and the fix to subagents, stay in the lead. Pick each subagent's reasoning level and fast or standard speed for the job, per the Subagents section.

Be scientific. Every shipped line traces to runtime evidence. Belt-and-suspenders that "might help" is a hypothesis, not a fix. It does not ship. When evidence refutes a hypothesis, revert what it motivated. The smallest change the evidence justifies ships, nothing more.

1. Reproduce it yourself on the matching surface via the control skill (Non-negotiables), even when a debug or instrumentation protocol says to ask the user to reproduce. Ask the user only with a stated, specific reason the control surface cannot reach the target, and only after driving it as far as it goes. If it won't reproduce directly, synthesize the trigger, tighten conditions, or instrument until it fires.
2. Binary-search the cause. Form the candidate hypotheses, then rule them out until one survives. Seed them with `emad-how` over the affected subsystem and the **emad-why** skill for regression history. Each pass, take the split that cuts the most remaining problem space, get runtime evidence, eliminate. When program state is unclear, add instrumentation or logging and read it as the code runs. Don't guess. Drive a long or stubborn hunt with the host's recurring-schedule facility (written `/loop` in this text). Confirm the surviving *mechanism* with runtime evidence before the step-3 architect/interrogate fan-out.
3. Plan the fix. If it crosses a function boundary, `emad-architect` first. Delegate implementation to a subagent using your configured bug-fix model (default `code-model`) with a specific scope.
4. Verify on the same surface. The original repro now passes. "Inconclusive" or wrong-surface is not a pass. Flag it. Unit tests show branch behavior, not bug absence.
5. Stage the commits so the failing repro lands before the fix in git history. See the **emad-tdd** skill for the failing-test-first cadence when the bug has a cheap local test path. Skip it when the test would be expensive, integration-heavy, or unclear.
   This is the canonical **sequence-verifiable-units** principle, the failing test first and the fix on top.
6. Run **Opening a PR**.

**Reply:** what was broken, root cause, fix, how you verified. Paste failing-then-passing repro output verbatim.

#### Emad integration

- Create a numbered bug-fix folder via `python3 tools/new_feature.py bug-<slug>` and record the repro, root-cause hypothesis, regression test seam, and verification evidence in `03-execution-log.md` and `03-verification-report.md`.
- **Video Bug Repro (`emad-watch`):** When the bug report includes a video URL, screen recording, or Loom, automatically invoke `emad-watch` to extract visual keyframes and transcript, present the detailed breakdown to the user, and obtain human confirmation before proceeding to Phase 1.
- **Mandatory 6-Phase Tight Red-Loop Diagnosis (Merged `diagnosing-bugs`):**
  1. **Redact Secrets First:** Replace every credential, token, or auth header in logs/outputs with `<REDACTED>`.
  2. **Phase 1 — Build a Tight Red-Capable Feedback Loop:** Before guessing theories, construct a single fast, deterministic, agent-runnable command (failing test, curl/CLI invocation, headless Playwright script, or trace replay) that reproduces the exact user symptom and goes red.
  3. **Phase 2 — Reproduce & Minimise:** Shrink inputs, config, and steps one at a time, re-running the loop after each cut until every remaining element is load-bearing.
  4. **Phase 3 — Hypothesise (3–5 Ranked Falsifiable Predictions):** State `"If <X> is the cause, changing <Y> will make the bug disappear."`
  5. **Phase 4 — Instrument One Variable at a Time:** Tag every temporary debug log with `[DEBUG-xxxx]` so cleanup is a single grep; for perf regressions, measure baseline timings before bisecting.
  6. **Phase 5 — Failing Regression Test at the True Seam (`emad-tdd`) + Fix:** Turn the minimal repro into a failing test at the real call-site seam, observe it fail (Red), apply the root-cause fix (`fix-root-causes`), and observe both the seam test and the Phase 1 loop pass (Green).
  7. **Phase 6 — Cleanup & Post-Mortem:** Remove all `[DEBUG-xxxx]` probes, state the confirmed hypothesis in the commit message, and run the automated `emad-03-action` gate chain (pausing for explicit human **"Okay, push"** confirmation before `git push`).
- Read `.agents/skills/emad-principles/SKILL.md` before executing the playbook; load `references/automatic-delegation.md` only when coordinating helpers, and load `.agents/skills/emad-caveman/SKILL.md` / `.agents/skills/emad-ponytail/SKILL.md` when their gates apply.
- When the playbook modifies code, automatically run the `emad-03-action` post-code gates (`emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification`, `emad-code-review`, `emad-review`, and Pre-Push Security Check) and write concise English evidence to `emad-project/<NNN-slug>/03-verification-report.md`.
- **Human-Gated GitHub Push:** Never run `git push` or open/merge a remote PR automatically; always present the green Pre-Push Readiness Summary and wait for explicit human approval (**"Okay, push"**).
