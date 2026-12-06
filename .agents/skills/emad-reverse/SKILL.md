---
name: emad-reverse
description: "Unified reverse-engineering, app/concept deconstruction, and cybersecurity router backed by vendor/reverse-skill (45+ specialist modules across binary, APK/iOS, JS, firmware, API, code-audit, and pentest). Automatically invoked by emad-ask, emad-01-design, emad-02-plan, and emad-03-action."
---

# Emad Reverse — Reverse Engineering, Deconstruction & Security Router

## Overview

This skill unifies the full `vendor/reverse-skill/` router and 45+ specialist cybersecurity modules under the `emad-*` workflow. The user never needs to invoke `reverse-skill` by name: whenever a request involves deconstructing or rebuilding an existing application/concept, analyzing binaries (`exe`, `dll`, `so`, `elf`, `macho`, `.NET`, `Go/Rust`), Android/iOS packages (`apk`, `ipa`), frontend JS signatures/DSL VMs, firmware/IoT, protocols/PCAPs, CTF challenges, or security auditing/pentesting, this skill runs automatically.

**Implicit trigger (code-enforced):** `python3 tools/emad.py route "<request>"` returns `reverse_required: true` and the matched `external_reference` whenever a request cites behavior in another product, in English ("like in Trello", "Shopify has", "same as Notion", "Linear-style") or Arabic (for example "zay" / "nafs ... elli fi" + an app name). On that signal this skill is mandatory inside `emad-01-design` even though the user never said "reverse". For a named product with no artifact, start with public docs, screenshots, and demos (passive, no scope gate needed); any live probing still requires `scope.md` + human approval.

See `references/modules.md` for the full generated table of all 44 `routing.json` routes (`R0-R45`), sub-skills, and CTF Sandbox modules.

## Step 1 — Code-Enforced Route via Single Source of Truth (`routing.json`)

Run the Emad wrapper (works identically across macOS/Linux/Windows and maps to the right Emad stage) OR native router:
```bash
python3 tools/reverse_gate.py route --hint "<task>" --write-scope
```
Platform-native entrypoints under `vendor/reverse-skill/`:
- **macOS / Linux / Kali:** `bash vendor/reverse-skill/skills/scripts/master-route.sh --hint "<task>"`
- **Windows:** `powershell -NoProfile -ExecutionPolicy Bypass -File vendor/reverse-skill/skills/scripts/master-route.ps1 -Hint "<task>"`
Read `vendor/reverse-skill/skills/MASTER-ROUTING.md` and `vendor/reverse-skill/skills/routing.md` when disambiguating.

## Step 2 — Mandatory Scope & Auth Gate (`scope.md`)

Before ANY active scan, dynamic hook, exploit, or target `ACT`:
1. Initialize `work/<case>/scope.md` using `case-init`:
   - **Local files / offline samples / project source code:**
     ```bash
     bash vendor/reverse-skill/skills/scripts/case-init.sh --hint "<task>" --case-name "<case>" --preset offline-sample --sample "<path>"
     ```
   - **Live / network targets:** Initialize `scope.md` with `auth.status=pending`; obtain explicit human approval for the exact target. Set `EMAD_REVERSE_APPROVAL_FILE` to a user-controlled JSON file outside the project containing `status: granted`, exact `assets` array, `approved_by`, and `approved_at`. Only then set `auth.status=granted` and run the gate.
2. Verify the hard gate (`--force` / `-Force` NEVER bypasses `auth.status=granted`):
   ```bash
   bash vendor/reverse-skill/skills/scripts/case-guard.sh --case-root work/<case>
   ```

## Step 3 — Lazy-Load One PRIMARY Specialist & Automatic Tool Bootstrap

1. Open ONLY the matched `PRIMARY` specialist `SKILL.md` under `vendor/reverse-skill/skills/<module>/SKILL.md` (or `vendor/reverse-skill/CTF-Sandbox-Orchestrator/` for CTF) — preserve progressive disclosure so context stays lean.
2. Check `vendor/reverse-skill/skills/tool-index.md` and `python3 tools/reverse_gate.py detect-tools` for verified local tool paths. Never guess binary paths.
3. For missing auto-installable capabilities, run `bash vendor/reverse-skill/skills/scripts/bootstrap-reverse.sh <cap>` and refresh the tool index, then verify availability. Report failed installs and manual-only capabilities accurately. Tool installation does not authorize probing a live target.

## Step 4 — Evidence Chain, Strict Hash Gate & Emad Stage Handoff

1. Produce structured `Evidence -> Finding -> Path` records per `vendor/reverse-skill/skills/ops/evidence-finding-path.md` with real SHA-256 `content_hash` entries.
2. Enforce the combined scope + SHA-256 evidence gate before handoff (`validate_feature.py` also invokes this gate automatically whenever `work/<case>` is referenced in `03-verification-report.md`):
   ```bash
   python3 tools/reverse_gate.py verify-case work/<case> --require-strict
   python3 vendor/reverse-skill/skills/case-review/scripts/review_case.py work/<case> --verify-hashes --strict
   ```
3. Feed verified findings directly into the calling Emad stage:
   - **`emad-01-design`:** Ground `01-interview-decisions.md` and `<NNN>-<slug>-design.md` in deconstructed capabilities, flows, and constraints when rebuilding an app/concept.
   - **`emad-02-plan`:** Feed reversed API/protocol contracts and threat-model mitigations into `02-architecture.md` and `02-verification-plan.md`.
   - **`emad-03-action`:** Execute security audits (`code-audit`, `api-security`, `supply-chain-security`) or reverse tasks and store sanitized evidence under `emad-project/<NNN-slug>/verification/` linking the verified `work/<case>` package.

## Emad project integration override

- Invoked automatically by `emad-ask`, `emad-01-design`, `emad-02-plan`, or `emad-03-action` whenever reverse engineering, app/concept deconstruction, or security auditing is needed, including implicit references to features in other programs.
- Strictly enforces `tools/reverse_gate.py verify-case` (`work/<case>/scope.md` + `review_case.py --verify-hashes --strict`) before any active `ACT` or handoff.

## Emad output and next step

**Integrated Helper — Reverse Engineering, App Deconstruction & Security Router.** Output: Scope-gated reverse engineering, app/concept deconstruction, security auditing, and Evidence->Finding->Path outputs.

- **On pass:** Feed verified `Evidence -> Finding -> Path` outputs into `emad-01-design` (for deconstruction/rebuild specs), `emad-02-plan` (for reversed contracts & security controls), or `emad-03-action` (for security audits, patches, & verification reports).
- **On gap/fail:** If `work/<case>/scope.md` lacks `auth.status=granted` (for live targets), STOP before ACT and ask the human for explicit authorization. If a required tool remains unavailable after automatic bootstrap, report the exact failure or manual setup needed.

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
