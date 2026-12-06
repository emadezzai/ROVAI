### Feature

**You own the design. Plan, review, verify.** Delegate implementation. Stay in the lead.

1. `emad-how` over the affected subsystem.
2. `emad-architect` for parallel design exploration.
3. Write the throughput checkpoint as four todo items. A dimension that genuinely does not apply (single file, no fan-out) keeps its item with `n/a: <reason>` rather than being dropped:
   - **Blocking first steps.** Gates run before fan-out.
   - **Independent workstreams.** Disjoint files, services, or layers parallelize. Shared writes serialize.
   - **Shared mutable state.** Default to splitting the target (the **separate-before-serializing-shared-state** principle). Serialize only for real invariants.
   - **Smallest safe decomposition.** If one worker is best, name why.
4. Delegate code-writing to a subagent using your configured feature model (default `code-model`) with a specific scope (file paths, named data shape and its organizing structure per **model-the-domain**, a state machine over scattered booleans, a table/registry over branching, a typed model over repeated shape assumptions, chosen before the delegate writes logic, and success criteria). Pick each subagent's reasoning level and fast or standard speed for the job, per the Subagents section. When the implementation admits multiple valid shapes (error handling, abstraction layer, test structure), delegate via the **emad-arena** skill instead so the runners surface the alternatives and the cross-judge guards the pick. Mandatory: no skip-with-reason escape, and Laziness Protocol does not override it (the gain is review separation, not lines saved). A subagent forbidden to spawn satisfies this by owning the diff directly with the same review separation. No "standing by" reply that waits on a nested agent. Comments per **Comments**. Surgical edits, re-ground against the source for upstream-derived files. Port shared-primitive improvements to all consumers and verify each. Commit liberally.
5. Verify on the matching surface. "Inconclusive" or wrong-surface is not a pass. Flag it.
6. Rebase into small, ordered commits. Stack follow-ups.
   Use the **sequence-verifiable-units** principle, building, verifying, and committing each small unit before the next.
7. If the design is contested, `emad-interrogate` before shipping.
8. Run **Opening a PR**.

Code-coupled work (one feature, one migration) goes to a single owner with the checkpoint inline. That owner fans out internally after the blocking phase. Parent-level fan-out is for slices that produce independent artifacts (audits, cross-subsystem investigations, competing experiments). Rewrite the checkpoint at phase boundaries. Spawn a fresh owner rather than chaining interrupts.

**Reply:** what you built, what you chose and why, the throughput checkpoint, open decisions. Tables for design alternatives.

#### Emad integration

- A feature is not run from this file in Emad. `emad-01-design` owns the interview and the design, `emad-02-plan` owns the architecture, contracts, verification plan and task cards, and `emad-03-action` owns the implementation and the gates.
- Use this file only for step 3 (the throughput checkpoint) and the delegation rules of step 4; apply both inside Plan and Action. The PR steps apply only on request.
- Read `.agents/skills/emad-principles/SKILL.md` before executing the playbook; load `references/automatic-delegation.md` only when coordinating helpers, and load `.agents/skills/emad-caveman/SKILL.md` / `.agents/skills/emad-ponytail/SKILL.md` when their gates apply.
- When the playbook modifies code, automatically run the `emad-03-action` post-code gates (`emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification`, `emad-code-review`, `emad-review`, and Pre-Push Security Check) and write concise English evidence to `emad-project/<NNN-slug>/03-verification-report.md`.
- **Human-Gated GitHub Push:** Never run `git push` or open/merge a remote PR automatically; always present the green Pre-Push Readiness Summary and wait for explicit human approval (**"Okay, push"**).
