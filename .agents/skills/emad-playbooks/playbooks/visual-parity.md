### Visual parity

**You own pixel-exact equivalence. The baseline is the spec. You do not touch it.** Equivalence is verified by image diff, not by eye.

1. Establish the baseline first, before any migration: a visual regression harness that screenshots the current component across its states, plus the target when matching two implementations. No baseline, no parity claim. A blocking prerequisite, not a follow-up.
2. Anti-shortcut clauses, stated and held: no harness modifications, no baseline tampering, no component restructuring to make a diff pass. If the baseline looks wrong, stop and ask, don't edit it.
3. Migrate one component at a time. Parallelize across worktrees, one owner per component (the **separate-before-serializing-shared-state** principle). Shared primitives migrate first as a blocking phase.
4. Verify each component against its baseline via image diff on the matching surface via the control skill. A nonzero diff is a fail. Investigate the pixel delta. `/loop` per component until the diff is zero.
5. Run **Opening a PR** per component or per safe batch.

**Reply:** components migrated, the diff result for each, the baseline harness location, what's left.

#### Emad integration

- Read `.agents/skills/emad-principles/SKILL.md` before executing the playbook; load `references/automatic-delegation.md` only when coordinating helpers, and load `.agents/skills/emad-caveman/SKILL.md` / `.agents/skills/emad-ponytail/SKILL.md` when their gates apply.
- When the playbook modifies code, automatically run the `emad-03-action` post-code gates (`emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification`, `emad-code-review`, `emad-review`, and Pre-Push Security Check) and write concise English evidence to `emad-project/<NNN-slug>/03-verification-report.md`.
- **Human-Gated GitHub Push:** Never run `git push` or open/merge a remote PR automatically; always present the green Pre-Push Readiness Summary and wait for explicit human approval (**"Okay, push"**).
