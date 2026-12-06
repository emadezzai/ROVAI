# 014 agent-skill-discovery — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: the agent picks the right skill on its own, like Comet shortcuts, without the user typing `/slug`.
2. Core problem: skills are invisible to the model; only explicit slash commands apply them.
3. Scope: Medium.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Medium | — | CONFIRMED | all | — |
| D-01 | Visual direction | "No AI slop, enterprise" | Midad tokens, line icons, no emoji, no gradients/glow, one accent for primary/focus/selection | Shared kit `skills-design-kit/` for 014–023 | CONFIRMED | §5 | AC-07 |
| D-02 | How does the model find skills? | — | Name+description catalog in system prompt, `use_skill` tool loads full body | Progressive disclosure keeps prompt small; cost: one extra tool round-trip | CONFIRMED | §6 R1,R3 | AC-01 |
| D-03 | Per-skill control | — | `invocation: both/user/agent` | Mirrors Agent Skills "disable-model-invocation"; three options cover all cases | CONFIRMED | §6 R2,R6 | AC-02 |
| D-04 | Catalog cap | — | 50 entries / ~4k tokens | Keeps first-token latency flat; overflow visible | CONFIRMED | §6 R1 | AC-04 |
| D-05 | User override | — | "Change" reruns the turn; history keeps the first answer collapsed | Rerun is simpler than mid-stream swap | CONFIRMED | §5 | AC-03 |
| D-06 | Emoji icons on existing skills | — | Map to fixed line-icon keys on read | No data migration | CONFIRMED | §6 R7 | AC-07 |
| D-07 | Agent may confirm before using a skill? | — | Not asked; attribution + Change is enough | Fewer interruptions; revisit for skills with side-effect tools | CONFIRMED | §6 | — |

## Glossary
- Skill catalog: the list of `slug: description` lines the model sees each turn.
- Invocation policy: who may start a skill (user, agent, both).
- Attribution line: the one-line "Using skill X · Change" header above an answer.
