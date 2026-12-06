---
name: emad-ask
description: "Default orchestrator and skill router for the Emad workflow. Whenever the user does not specify a skill, automatically classifies the intent (bug fix, refactor, feature design, plan, or action) and executes the right primary Emad skill or playbook."
---

# Ask Emad — Default Orchestrator & Router

Route any unprefixed user request to the appropriate primary Emad workflow stage (`emad-01-design`, `emad-02-plan`, `emad-03-action`) or operational playbook (`emad-playbooks`) and execute it immediately.

## How to Decide & Execute

1. **Machine state first:** Run `python3 tools/emad.py status`. If it prints `BLOCKED`, run `emad-setup` until it prints `READY`, then resume routing. Never route from memory of what "probably" exists.
2. **Deterministic route:** Run `python3 tools/emad.py route "<the user's request, verbatim>"`. Follow its JSON: `stage` is the stage to run, `mode: "micro"` / `micro_track: true` selects the fast lane for tiny safe edits, `reverse_required: true` makes `emad-reverse` mandatory even though the user never said "reverse", `fix_track: true` means the defect track (`python3 tools/new_feature.py --fix <slug>`; `micro_track` takes precedence for tiny safe edits), and `external_reference` names the product being referenced. Override the route only with a stated reason.
3. **Memory before work:** Run the `recall` command from the route output, then read `emad-project/memory/MEMORY.md`, the matching memory files, and `## Learned Rules` in `emad-project/CONSTITUTION.md`. Apply them. They are lessons from earlier failures in this project (`.agents/skills/emad-principles/references/self-improvement.md`).
4. Read `AGENTS.md`, `CLAUDE.md`, and `CODE.md` when present. Apply `emad-caveman` token efficiency and `emad-ponytail` anti-bloat discipline.
5. Classify the request (the route output decides; this list explains it) and route to one of the three primary stages (or `emad-watch` first when a video is shared):
   - **Video URL or local video file shared:** Execute **`emad-watch`** FIRST to extract visual frames and transcript, present a detailed breakdown of what the video contains in chat, and **PAUSE for explicit human confirmation** before starting any editing, design, or code changes.
   - **Reverse engineering, an implicit feature reference to another app/program, app/concept deconstruction, rebuild from artifact, binary/APK/JS/firmware analysis, or security audit/pentest (when `emad-reverse` is installed):** Automatically run `python3 tools/reverse_gate.py route --hint "<task>"` via **`emad-reverse`** inside the matching primary stage — **`emad-01-design`** when deconstructing an app/concept or referenced feature to design or rebuild it, **`emad-02-plan`** when reversed contracts/threat models shape architecture, or **`emad-03-action`** for direct security audits, SAST, API/pentest checks, or binary/JS/APK analysis (never requiring the user to ask for `reverse-skill` by name; always enforcing `work/<case>/scope.md` and `tools/reverse_gate.py verify-case` before any active `ACT` or handoff).
   - **New feature, redesign, or unclear product scope:** Execute **`emad-01-design`** (which automatically invokes `emad-grilling`, `emad-domain-modeling`, `emad-how`, and `emad-why`).
   - **Confirmed design ready for architecture, contracts, verification planning, and task breakdown:** Execute **`emad-02-plan`** (which automatically invokes `emad-architect`, `emad-codebase-design`, `emad-arena`, `emad-ponytail`, and `emad-verification`).
   - **Planned task cards ready for implementation, or a direct code change / bug fix:** Execute **`emad-03-action`** (or the matching playbook in `emad-playbooks` under Action ownership), which automatically implements the code and runs the full post-code chain (`emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification`, `emad-live-testing`, `emad-interrogate`, `emad-code-review`, and `emad-review`).
   - **Micro change (`micro_track: true`):** Execute **`emad-03-action` micro lane**: inspect the real diff first, keep it to the smallest complete change, run only the targeted check plus `tools/security_gate.py` and a concise diff review, and expand to the full gate chain immediately if the diff exceeds the micro boundary or touches auth, data, UI behavior, migrations, or contracts.
6. **Immediate Execution:** State the selected primary stage in one concise line and immediately execute it without waiting for permission (except after `emad-watch` extracts a video, where you MUST present the video breakdown and wait for human confirmation before editing any files). Only pause at routing if the user explicitly asked a meta-question ("which skill should I run?").
7. **Stage gates are code:** Every stage starts with `python3 tools/emad.py enter <design|plan|action> <NNN-slug>` and obeys a `BLOCKED` result. Action ends only when `python3 tools/emad.py finish <NNN-slug>` prints `READY`. Then show the owner `04-owner-proof.md` (plain English: what changed, screenshots, the record before/after, how to check it).
8. **On any failure, anywhere:** run `python3 tools/memory.py recall --error-file <log>` before debugging, and record the solved lesson with `python3 tools/memory.py add ...` afterwards.
9. If a request is genuinely ambiguous between two incompatible product behaviors, ask at most one targeted multiple-choice question. Never ask the user to inspect code or list files you can read yourself.

## Routing Table (29 Unified Skills)

| User Need | Primary Stage / Entry | Automatically Invoked Helpers |
|---|---|---|
| First run, or `tools/emad.py status` prints BLOCKED | `emad-setup` | `emad-verification` (Project Verifier Lifecycle), `emad-how` |
| Video URL or local video file shared | `emad-watch` | Extracts frames & transcript, presents detailed breakdown, and pauses for human confirmation before editing |
| Reverse engineering, app deconstruction, rebuild from artifact, or security/pentest | `emad-01-design` / `emad-02-plan` / `emad-03-action` | `emad-reverse` (auto-routes `vendor/reverse-skill/` `R0`–`R45` under strict `scope.md` gate + `Evidence->Finding->Path`) |
| Feature idea, redesign, or requirements discovery | `emad-01-design` | `emad-grilling`, `emad-domain-modeling`, `emad-how`, `emad-why`, `emad-caveman`, `emad-playbooks` (`prototype`), `emad-watch` |
| Architecture, contracts, verification plan, and task cards | `emad-02-plan` | `emad-architect`, `emad-codebase-design`, `emad-arena`, `emad-ponytail`, `emad-verification`, `emad-formal-verification`, `emad-caveman` |
| End-to-end implementation, guards, auto-verification & audit | `emad-03-action` | `emad-tdd`, `emad-typescript-best-practices`, `emad-swarm`, `emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification`, `emad-live-testing`, `emad-interrogate`, `emad-formal-verification`, `emad-code-review`, `emad-review`, `emad-caveman` |
| Bug fix, performance issue, refactor, PR, or long run | `emad-03-action` → `emad-playbooks` | `emad-tdd`, `emad-how`, `emad-why`, `emad-watch`, plus all `emad-03-action` quality and verification gates |
| Tiny safe edit (`micro_track: true`) | `emad-03-action` micro lane | Smallest diff, targeted check, `tools/security_gate.py`, concise diff review |

## Emad output and next step

**Integrated Helper — Default Orchestrator & Router.** Output: Intent classification and immediate execution of Design, Plan, Action, or Playbook.

- **On pass:** Immediately invoke the selected orchestrator (`emad-01-design`, `emad-02-plan`, `emad-03-action`, or `emad-playbooks`) without blocking.
- **On gap/fail:** If `emad-project/PROJECT.md` is missing, run `emad-setup` first, then resume the selected orchestrator.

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
