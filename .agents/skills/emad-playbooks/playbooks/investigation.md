### Investigation

**You own the answer. Plan, route, write.**

Investigation requests are read-only. They produce a cited explanation or a recommendation, not a code change.

1. Route through the **emad-how** skill. For motivation questions, also route through the **emad-why** skill.
2. Throughput checkpoint stays one line: `throughput checkpoint: n/a, read-only investigation`.
3. Produce the `emad-how`-shaped output (Overview / Key Concepts / How It Works / Where Things Live / Gotchas), or a recommendation with a tradeoffs table if the request is a decision between alternatives.
4. Apply the **emad-caveman** skill to the reply.

No PR, no babysit, no `emad-architect` unless the investigation precedes a code change. If it does, hand back to the user and re-route to Bug fix or Feature.

**Reply:** the investigation output. For "are we sure?" answers, include your real judgment with reasons. Push back if the premise is wrong (see Autonomy).

#### Emad integration

- Read `.agents/skills/emad-principles/SKILL.md` before executing the playbook; load `references/automatic-delegation.md` only when coordinating helpers, and load `.agents/skills/emad-caveman/SKILL.md` / `.agents/skills/emad-ponytail/SKILL.md` when their gates apply.
- When the playbook modifies code, automatically run the `emad-03-action` post-code gates (`emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification`, `emad-code-review`, `emad-review`, and Pre-Push Security Check) and write concise English evidence to `emad-project/<NNN-slug>/03-verification-report.md`.
- **Human-Gated GitHub Push:** Never run `git push` or open/merge a remote PR automatically; always present the green Pre-Push Readiness Summary and wait for explicit human approval (**"Okay, push"**).
