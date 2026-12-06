---
name: emad-watch
description: "Watch a video (URL or local path) using yt-dlp, ffmpeg scene frames, and captions/Whisper. Extracts visuals and transcript, presents a detailed breakdown to the human for confirmation, and routes to Design or Action."
---

# Emad Watch — Video Extraction & Human Confirmation Gate

## Overview

This skill processes video inputs (YouTube, Vimeo, Loom, X, Twitch clips, or local `.mp4`/`.mov`/`.webm` files) by extracting a timestamped transcript (native captions first, Whisper API as fallback) and scene-aware visual keyframes via `ffmpeg`.

## Tool Dependencies & Preflight

1. Requires `ffmpeg`, `ffprobe`, and `yt-dlp` in PATH.
2. On first run, the preflight check is executed automatically:
```bash
python3 "${SKILL_DIR}/scripts/setup.py" --check
```
If missing binaries or setup is incomplete, run:
```bash
python3 "${SKILL_DIR}/scripts/setup.py"
```

## Core Workflow & Mandatory Human Confirmation Gate

Whenever the user provides a video URL or local video file:

### Step 1 — Run Watch Extraction
```bash
python3 "${SKILL_DIR}/scripts/watch.py" "<source>" --detail balanced
```
- Use `--detail transcript` for transcript-only extraction.
- Use `--start` and `--end` to zoom into specific timestamps.
- Read all extracted frame images using the file reading tool to inspect UI layouts, diagrams, code, and errors.

### Step 2 — Mandatory Pre-Execution Human Confirmation Gate (CRITICAL)

**NEVER start editing code, modifying files, or executing implementation directly after watching a video.**

Before taking any action, you MUST present a comprehensive, structured breakdown in chat detailing what the video contains:

1. **Video Metadata & Source:** Duration, resolution, source URL/path, and caption method.
2. **Visual Observation (Keyframes):** Exact UI layouts, interactions, visual bug symptoms, code snippets, architectural diagrams, and error banners shown on screen.
3. **Dialogue & Audio Content:** Key spoken or captioned statements with timestamps.
4. **Extracted Intent & Requested Changes:** The concrete problem to solve, feature to build, or behavior to modify as inferred from the video.

You MUST conclude with this explicit confirmation prompt:
> **"Please confirm if this understanding accurately reflects what is in the video and what you want done before we begin editing/implementation."**

**PAUSE AND WAIT.** Do not write any code, create task cards, or touch files until the user explicitly confirms the breakdown.

### Step 3 — Post-Confirmation Route to Emad Stages

Once the user confirms the breakdown:
- **New Feature / Redesign:** Hand off to `emad-01-design` (recording the extracted video observations in `01-interview-decisions.md` as baseline ground truth).
- **Bug Fix / Defect Repro:** Hand off to `emad-03-action` or `emad-playbooks` (`bug-fix.md`) (using the video repro as the failing red-loop scenario).
- **Conceptual / Instructional:** Answer the question directly with timestamped citations.

## Working Directory Cleanup

After user confirmation and handoff, clean up the temporary working folder when no longer needed:
```bash
rm -rf "<work-dir>"
```

## Emad project integration override

- Invoked automatically by `emad-ask` when a video URL or file path is shared, or by `emad-01-design` and `playbooks/bug-fix` when requirements or bug repros are in video format.
- Always presents the full content breakdown and waits for human confirmation before modifying any code.

## Emad output and next step

**Integrated Helper — Video Extraction & Human Confirmation Gate.** Output: Video transcript & scene frame extraction, detailed content presentation, and confirmation gate before editing.

- **On pass:** Present the detailed video breakdown (metadata, transcript, visual keyframes, and extracted intent) and wait for the human to confirm understanding before starting any editing or implementation in `emad-01-design` or `emad-03-action`.
- **On gap/fail:** If video download, transcription, or frame extraction fails, report the error plainly and ask the user for a direct link or local video file.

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
