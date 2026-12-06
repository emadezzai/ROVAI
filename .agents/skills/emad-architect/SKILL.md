---
name: emad-architect
description: "Sketch types, signatures, and module structure before code, then stay in the loop while implementation fills in. Use for /emad-architect, 'architect this', 'design this', or non-trivial work where jumping to code would lock in the wrong shape."
disable-model-invocation: true
---

# Architect

Sketch types, function signatures, class shapes, and module boundaries with `not implemented` bodies and pseudocode. Synthesize across multiple model perspectives, then fill in code against the chosen sketch.

## Start

Open a todolist with one entry per phase before starting.

1. Ground
2. Sketch
3. Agree
4. Implement
5. Scrap

## Phase A: Ground the problem

Build a real mental model of every system the new code touches. Run the **emad-how** skill over the relevant subsystems. Naming a file isn't grounding. Produce the architectural explanation `emad-how` prescribes. If the design redefines ownership or layering, also run the **emad-why** skill on the existing shape so the rationale becomes a constraint, not a guess.

Skip Phase A only when the work is genuinely greenfield with no surrounding system to integrate.

## Phase B: Sketch

Run the **emad-arena** skill with the design-sketch task and the Phase A grounding artifacts. Pass `references/runner-prompt.md` as each runner's prompt.

Take the runners from the `architect runners` line in the Model roles section of `emad-project/PROJECT.md`, in place of the `arena runners` line. If that section or that line is missing, use `judgment-model` and `code-model`. Alias and rejected entries follow the runner rules in the **emad-arena** skill's Phase A.

Design it twice. Require at least two structurally distinct candidates before synthesis, even when the first looks sufficient. This is the **exhaust-the-design-space** principle made concrete. Whole-shape alternatives, not point fixes inside one shape.

Screen every candidate against [`references/design-red-flags.md`](references/design-red-flags.md) before synthesis. Assume the next contributor is an agent that sees only the files it opened, copies the nearest example, and takes the shortest path that compiles. Prefer the design where a change that looks right from one file is right for the whole repo.

Compare viable candidates on interface depth. Prefer the design that hides more complexity behind a smaller, simpler public surface. A rich interface can keep call chains short by concentrating capability instead of scattering it across layers.

Arena returns one synthesized design package. Its synthesis decision fills the rationale's "Synthesis decision" section.

## Phase C: Agree (opt-in)

Default: proceed directly to implementation with the synthesized design. No human checkpoint.

Opt in to a checkpoint when the invoker explicitly asks: "/emad-architect with checkpoint," "stop and show me before implementing," or similar. Then surface the synthesized design and pause for sign-off.

The synthesis can ship as its own commit either way, as the "scaffold first" mode of the **foundational-thinking** principle. Planned and scoped breakage during fill-in is fine, per the **outcome-oriented-execution** principle. For adversarial pressure on the design before implementing, run the **emad-interrogate** skill on the synthesized sketch.

If the human pushes back on the shape (in a checkpoint or after the fact), treat that as Phase A evidence. Re-ground and re-run Phase B before writing more code.

## Phase D: Implement against the sketch

Replace `not implemented` bodies with code, pseudocode with logic. The synthesized sketch is the contract. Deviations from it are signal to surface, not friction to absorb silently. If a function needs a parameter the sketch didn't anticipate, ask whether the sketch was wrong, the requirement was missed, or the implementation is overreaching.

## Phase E: Scrap when the architecture is wrong

If implementation keeps producing friction the sketch can't absorb, throw the sketch out. Don't bolt fixes onto a wrong design, per the **redesign-from-first-principles** and **fix-root-causes** principles.

The signal is a *pattern*, not single instances. Tells:

- The same shape of workaround appearing repeatedly across unrelated code.
- Multiple unrelated edge cases that all need special-case branches.
- Types that need escape hatches (`any`, casts, optional fields always set in practice) to compile.
- The "we need a lock" reflex when the sketch said the state wasn't shared.
- Callers having to know the abstraction's internal rules to use it.
- Two or more independent Phase D deviations of the same shape across the implementation.

Use judgment. A few edge cases don't condemn an architecture. Some problems are legitimately complex. Complexity in the data is not complexity in the design.

When you scrap:

1. Re-run the **emad-how** skill over what's been built.
2. Redesign as if the new constraints had been day-one assumptions, per redesign-from-first-principles.
3. Subtract before adding, per the **subtract-before-you-add** principle. The new sketch should be smaller than the old one before it grows.
4. Return to Phase B and re-run arena.

## Outputs

The caller's usage is written first and the type sketch derived from it. One file with new types and signatures for small changes. Module map plus type definitions for larger work. The rationale ships alongside, shaped per `references/rationale-template.md`, including the usage sketch and the synthesis decision.


## Emad harness adaptation

Read `../emad-principles/references/harness-adaptation.md` once per run and apply its mapping table to every host-specific term below (subagent tool, model slugs, transcripts, `/loop`, built-in skills, `.cursor` paths).

## Emad project integration override

Emad stage mapping:

- Phases A to C (ground, sketch, agree) run automatically inside `emad-02-plan`. Write the caller usage sketch first, then types, signatures, module boundaries, API/data contracts, rationale from `references/rationale-template.md`, and the synthesis decision into `02-architecture.md` in the numbered feature folder. Write all documentation in concise English (`emad-caveman` and `emad-ponytail` discipline).
- Phases D and E run inside `emad-03-action`. Implementation follows `02-architecture.md`, and the task cards in `02-task-cards.md` reference it.
- Plan ends at a confirmed architecture, and Action starts only from a confirmed design and plan. If the sketch contradicts the confirmed design, return to `emad-01-design`.
- Scrap (Phase E): when implementation produces repeated friction that the sketch cannot absorb, record it in `03-execution-log.md`, return to `emad-02-plan`, update `02-architecture.md` and `02-task-cards.md`, then continue. Never patch around a broken design silently.
- Design twice is mandatory. With no subagent facility, produce at least two structurally different candidates sequentially and record `isolation: none`.
- Load `.agents/skills/emad-principles/references/automatic-delegation.md` only when coordinating helpers. Automatically execute applicable helpers in the same run, return to the current owner, and obey its ownership/termination rules.

## Emad output and next step

**Integrated Helper — Pre-Code Interface Sketch & Multi-Candidate Synthesis.** Output: Caller usage sketch, 2+ structurally distinct candidates, red-flag check, and synthesis in 02-architecture.md.

- **On pass:** Write the caller usage sketch, candidate comparison, and synthesized architecture into `02-architecture.md` and resume `emad-02-plan`.
- **On gap/fail:** If implementation friction in `emad-03-action` invalidates the sketch (scrap), return to `emad-02-plan` and revise `02-architecture.md`.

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
