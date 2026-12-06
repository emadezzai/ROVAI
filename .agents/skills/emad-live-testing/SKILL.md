---
name: emad-live-testing
description: "Run real browser end-to-end testing of a web application using Playwright or browser tools, capture screenshots into numbered verification folders, visually inspect UI craft/accessibility/state in bounded passes, and enforce environment write safety."
---

# Emad Live Testing — Real Browser V3 & UI Craft Driver

## Automatic Helper Routing

Read `.agents/skills/emad-01-design/references/ui-craft.md` at entry for browser UI work; load `.agents/skills/emad-principles/references/automatic-delegation.md` and `timesheet.md` only when coordinating helpers or recording time. This skill is invoked automatically by `emad-03-action` (via `emad-verification`) whenever the project or feature includes a browser UI.

## Procedure

1. **Enforce the Environment Gate (`references/browser-protocol.md`):**
   - Check the target environment in `emad-project/PROJECT.md` and `01-interview-decisions.md` before executing any request.
   - **Production:** Strictly `write-BLOCKED` (read/navigate and screenshot only; never create, edit, or delete records).
   - **Development / Staging:** Execute real record creation and full operational cycles, followed by cleanup of scratch test records.
2. **Start Application & Authenticate:**
   - Use the live dev loop: `python3 tools/devloop.py start` (idempotent) and read the URL / `cdp:<port>` from `python3 tools/devloop.py url`. Never package or install a build to test a change; UI edits hot-reload and `devloop restart` covers main-process/server changes.
   - **Electron / desktop Chromium apps:** drive and capture the live window over CDP. Take screenshots with `python3 tools/evidence.py screenshot --dir <d> --cdp <port> [--match <window title/url>]` and read visible state with `python3 tools/cdp.py eval '<js>' --port <port>` (wrap it in `evidence.py run`). Permanent E2E coverage goes in the project's own Playwright `_electron` suite at the location in `emad-project/TEST-MAP.md`.
   - If a project verification skill (`.agents/skills/emad-verify-<app>/SKILL.md`) exists, run its Launch, Doctor, and Drive procedures first.
   - Confirm backend and frontend readiness signals. Log in using the single reusable fixture/test account specified in `PROJECT.md` (never create random accounts per run, never use real production credentials).
3. **Drive Full User Journeys & 8 UI States End-to-End (`ui-craft.md`):**
   - Prefer headless Playwright (Node API or CLI) for deterministic speed; fall back to DevTools/browser MCP tools when needed.
   - Exercise the complete vertical slice: entry navigation → form input & client validation → API/RPC call → database persistence → page reload → read back persisted state on screen.
   - Verify the 8 interactive states from `ui-craft.md`: initial/skeleton loading, empty state, populated happy path, in-flight disabled state, inline field error, network error recovery, permission state, and keyboard/focus accessibility (`Tab`, `Enter`, `Escape`, `:focus-visible`) across desktop (`1280x800`) and mobile (`390x844`) viewports.
4. **Visual Loop Feedback (Mandatory Capture → Inspect → Fix → Re-verify):**
   - Run Playwright with its JSON reporter and save the resulting report alongside console/network/state readbacks in the AC's numbered folder: `emad-project/<NNN-slug>/verification/<NN>-<ac-slug>/screenshot.png`, `run.log`, and `playwright-report.json`. The screenshot must show the tested UI at a usable resolution (at least 100px in both dimensions). Cite all three paths in the AC evidence cell. Produce them through `tools/evidence.py`: run the Playwright command with `evidence.py run --dir <folder> -- "<command>"` (new files in the folder are recorded automatically), use `evidence.py screenshot --dir <folder> --url <url>` for a quick page capture, or register files with `evidence.py attach`. Files not in the folder's `manifest.json` fail validation. Open every screenshot and inspect it before recording a verdict.
   - **Mandatory Visual & Craft Inspection:** Open and inspect every captured screenshot using `read_file` to verify visual hierarchy, spacing rhythm, absence of nested box-in-box clutter, text legibility, contrast, and state accuracy. Saving a file without inspecting it is never a pass.
   - **Bounded 2-Pass Ceiling (`impeccable` rule):** Run **Pass 1** (capture desktop `1280x800` + mobile `390x844` and inspect via `read_file`), fix all visual/functional defects in a single batch in `emad-03-action`, run **Pass 2** to confirm the fixes, and stop — never spin in open-ended micro-polish loops.
5. **Record Visual Loop Feedback & Enforce `visual_e2e_gate.py`:**
   - Record all V3 E2E results, artifact paths, and a `## Visual Loop Feedback` table (`| Pass | Viewports / States | Defects Found | Fix Applied | Verdict |`) directly in `03-verification-report.md`.
   - Verify with `python3 tools/visual_e2e_gate.py verify emad-project/<NNN-slug> --require-visual-loop` (also enforced automatically by `tools/validate_feature.py`).

## Emad output and next step

**Integrated Helper — Real Browser E2E Execution, 8-State UI Craft & Visual Inspection.** Output: Playwright/browser user journeys driven with bounded 2-pass visual/a11y inspection and state readback.

- **On pass:** Save inspected screenshots and state readback logs under `verification/NNN-*/`, record V3 results in `03-verification-report.md`, and return to `emad-verification`.
- **On gap/fail:** If a visual or functional defect appears, fix the root cause in `emad-03-action` and rerun the live scenario.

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
