Emad stage mapping:

- Phases A to C (ground, sketch, agree) run automatically inside `emad-02-plan`. Write the caller usage sketch first, then types, signatures, module boundaries, API/data contracts, rationale from `references/rationale-template.md`, and the synthesis decision into `02-architecture.md` in the numbered feature folder. Write all documentation in concise English (`emad-caveman` and `emad-ponytail` discipline).
- Phases D and E run inside `emad-03-action`. Implementation follows `02-architecture.md`, and the task cards in `02-task-cards.md` reference it.
- Plan ends at a confirmed architecture, and Action starts only from a confirmed design and plan. If the sketch contradicts the confirmed design, return to `emad-01-design`.
- Scrap (Phase E): when implementation produces repeated friction that the sketch cannot absorb, record it in `03-execution-log.md`, return to `emad-02-plan`, update `02-architecture.md` and `02-task-cards.md`, then continue. Never patch around a broken design silently.
- Design twice is mandatory. With no subagent facility, produce at least two structurally different candidates sequentially and record `isolation: none`.
- Load `.agents/skills/emad-principles/references/automatic-delegation.md` only when coordinating helpers. Automatically execute applicable helpers in the same run, return to the current owner, and obey its ownership/termination rules.
