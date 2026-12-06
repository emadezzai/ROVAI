- Unified V5 Formal Verification & TLA+ Statechart skill (combines formal verification skill creation, lifecycle maintenance, and TLA+ statechart model checking).
- Invoked automatically by `emad-02-plan` and `emad-03-action` (via `emad-verification`) when an AC has Risk Class R4 (concurrency, state machines, distributed locks, parsers, retries, or financial invariants).
- Every formal model or property check must first be shown failing on a deliberately broken variant before its pass on head is accepted as V5 evidence in `03-verification-report.md`.
- Keep formal verification outputs, TLA+ specs, and Mermaid statecharts under `emad-project/<NNN-slug>/verification/` in concise English. When TLC/Java or external solvers are unavailable, record `BLOCKED(missing prerequisite)` honestly and never fabricate V5.
- Load `.agents/skills/emad-principles/references/automatic-delegation.md` only when coordinating helpers. Automatically execute applicable helpers in the same run and return to the current owner.

