---
name: emad-setup
description: "One-time per-project setup for the Emad workflow. Detects multi-language stack profiles, verifies run and test commands by executing them, configures environment policy, generates the codebase map and project verification skill, authors human setup wizards when external credentials are needed, configures model roles, and writes emad-project/PROJECT.md."
---

# Emad Setup — Project Bootstrap, Multi-Stack Profiling & Verification Lifecycle Init

Setup runs once per project, and again whenever `python3 tools/emad.py status` prints `BLOCKED` (every stage runs that check on entry). It records verified facts so no downstream stage has to guess commands, stack profiles, surfaces, or verification drivers.

Read `.agents/skills/emad-principles/SKILL.md` and `references/stack-profiles.md` first. Inspect the repository directly; ask the user only for facts that cannot be observed in code or config.

## Foundation Contract (what setup must leave behind)

Setup is done only when `python3 tools/emad.py status` prints `READY`. That command checks this exact list, so no file is optional:

| File | Spec-Kit equivalent | Produced by |
|---|---|---|
| `emad-project/CONSTITUTION.md` (`Status: RATIFIED`) | constitution | Step 4, owner ratifies |
| `emad-project/STACK.json` + `ARCHITECTURE-HEALTH.md` | (none: environment awareness) | Step 1, `tools/project_scan.py` |
| `emad-project/PROJECT.md` | (none: verified commands) | Steps 2-3, 5-9 |
| `emad-project/TEST-MAP.md` | (none: how this project already tests) | Step 1, `tools/project_scan.py` (via `tools/test_map.py`) |
| `emad-project/devloop.json` (runnable apps) | (none: live dev mode) | Step 5, `tools/devloop.py detect --write` |
| `emad-project/CODEBASE-MAP.md` | (none: codebase map) | Step 10 |
| `emad-project/INDEX.md` | feature list | Step 11 |
| `emad-project/memory/MEMORY.md` | (none: agent memory) | Step 12 |
| `.agents/skills/emad-verify-<app>/SKILL.md`, named in `PROJECT.md` | (none: project verifier) | Step 8 |
| git pre-push gate (warning only) | (none) | Step 13 |
| Agent adapters for Claude Code, Codex, Devin, Antigravity (warning only) | (none) | Step 13, `tools/agents_setup.py install` |

Per feature, the stages then add `01-interview-decisions.md` + `<NNN>-<slug>-design.md` (spec), `02-architecture.md` + `02-verification-plan.md` + `02-task-cards.md` (plan + tasks), and `03-execution-log.md` + `03-verification-report.md` + `verification/` + `04-owner-proof.md` (implement + proof).

Re-run setup whenever `status` prints `BLOCKED`, the stack changes (new framework, database, edge server, or host), or `ARCHITECTURE-HEALTH.md` is older than the last dependency change. Re-runs preserve `## Manual notes`, the ratified constitution, and memory.

## Steps

1. **Scan the environment deterministically (no guessing):**
   - Run `python3 tools/project_scan.py`. It writes `emad-project/STACK.json` (components with plain-English roles, surfaces, `ui_surface`, stack profiles, env-var names, health) and `emad-project/ARCHITECTURE-HEALTH.md` (component table, auto-generated Mermaid system diagram, readiness scorecard of what is missing).
   - The same scan writes `emad-project/TEST-MAP.md`: how the project already tests (convention such as colocated `*.test.ts` or Odoo `tests/` per addon, test types present (unit, component, api, db, e2e), frameworks, run commands from the project's own scripts, an exemplar file per type, fixtures, and missing test types). Every later verification test follows this map.
   - Read both files, then load the guardrails for every listed profile from `references/stack-profiles.md`. Confirm exact versions from manifests/lockfiles and record them in `PROJECT.md` (`- Stack: ...`).
   - Read `AGENTS.md`, `CLAUDE.md`, `CODE.md`, `README.md`, CI configs, Dockerfiles, and compose files for anything the scanner cannot know (deploy targets, environments, who owns what).
2. **Identify the surface:** Start from `STACK.json.surfaces` (web-ui, api, mobile, desktop, cli, worker, library). Name the primary surface and the secondary surfaces, with entry points.
3. **Discover and verify commands (CI-first priority):**
   - Locate `install`, `build`, `typecheck`, `lint`, `test`, `e2e`, `verify`, and `launch` commands (checking CI workflows first so local pre-push checks match CI).
   - Run every safe non-destructive command through `python3 tools/evidence.py run --dir emad-project/setup-evidence/<NN>-<purpose> -- "<command>"` and record `yes — exit N — YYYY-MM-DD`. A command that cannot be run is recorded as `not run (reason)`, never fabricated as verified.
4. **Draft and ratify the Constitution (`references/constitution-template.md`):**
   - Draft `emad-project/CONSTITUTION.md` from STACK.json, the health scorecard and the code: security articles specific to the detected stack (for example Supabase RLS and service_role rules, or Nginx headers), verification rules, locked architecture choices, quality bar, and owner-communication rules.
   - Present it to the owner as a short plain-English list with one question: "Ratify as-is, or change anything?" On approval, set `Status: RATIFIED` with the date. Until then, `tools/emad.py enter` refuses every stage.
5. **Live dev loop (never package to verify):** For any runnable app (web, API, Electron/desktop, mobile, Odoo), run `python3 tools/devloop.py detect --write` and review `emad-project/devloop.json` with the owner: dev command, readiness signal, what hot-reloads, and what needs `devloop restart`. Verification always runs against this live dev process. Building installers (DMG/EXE/AppImage), copying app bundles, or full production builds are never part of verification; they belong only to an explicit release task.
   - **Electron/Chromium desktop apps:** the live window is inspected over the Chrome DevTools Protocol (`tools/cdp.py`). If `detect` prints the one-time dev-only snippet (`app.commandLine.appendSwitch('remote-debugging-port', process.env.EMAD_CDP_PORT)` guarded by `!app.isPackaged`), show it to the owner, add it to the main entry only after approval, and record it in `CONSTITUTION.md` amendments.
   - Run `python3 tools/devloop.py start` once and confirm it prints `READY` (a URL or `cdp:<port>`). Capture that with `evidence.py run`, then leave it running or stop it (`devloop stop`). Record the dev-loop facts (port, reload behavior, quirks) with `tools/memory.py add --type environment`.
6. **Record environment policy:** Read any existing environment rule or default to `development` with `- Production writes: BLOCKED` enforced (see `emad-live-testing`). Name where verification writes go (local DB, Supabase local/staging project, test tenant).
7. **Locate test accounts, fixtures, and external credential requirements (`references/wizard-template.sh`):**
   - Find seed scripts, test fixtures, and test accounts. Record environment variable names only (use `STACK.json.env`). Never write secrets, tokens, or passwords into `PROJECT.md`.
   - **Interactive Human Setup Wizard (merged `wizard`):** If the project requires external third-party credentials, OAuth dashboards, or cloud CI secrets that only a human can provision, generate an interactive bash script from `references/wizard-template.sh` (using `stage`, `open_url`, `ask_secret`, `write_env`, `confirm`), validate it with `bash -n`, and hand it to the user so they can populate `.env` safely.
8. **Initialize the Project Verification Skill Lifecycle (`emad-verification`):**
   - Check for an existing project verification skill (`.agents/skills/emad-verify-<app>/SKILL.md`).
   - If none exists, invoke `emad-verification` (Lifecycle Mode) to generate it with Doctor, Launch, Drive, Record-Proof and Feature Map sections tailored to every profile in STACK.json. Use `evidence.py` commands, not raw shell. Every UI surface gets an `evidence.py screenshot` recipe, and every data store gets a read-only `evidence.py snapshot` query (`.agents/skills/emad-verification/references/evidence-protocol.md`). Run it once and record its name under `## Verification` in `PROJECT.md` (`- Verification skill: emad-verify-<app>`).
9. **Configure model roles:** Default all model roles in `PROJECT.md` to `inherit-parent` unless the user specifies custom model slugs.
10. **Generate the Concise Codebase Map (`emad-project/CODEBASE-MAP.md`):**
   - Use parallel subagents (`emad-caveman` `cavecrew-investigator` format) to map the repository into one high-signal English document covering:
     1. Embedded system diagram (start from the Mermaid diagram in ARCHITECTURE-HEALTH.md and refine it with real module names) and a one-line plain-English role for each part.
     2. Directory & module inventory with exact responsibilities and entry points.
     3. Routes, CLI commands, APIs, data models, migrations, state storage, external services, and where each env var is consumed.
     4. Implemented boundaries vs known gaps, linking each FAIL/WARN row of ARCHITECTURE-HEALTH.md to the module that owns the fix.
11. **Write `emad-project/PROJECT.md` and `emad-project/INDEX.md`:**
    - Populate `references/project-template.md` in concise English and write `emad-project/PROJECT.md` (preserving `## Manual notes` on re-runs).
    - Create `emad-project/INDEX.md` with columns `| ID | Feature | Status | Design | Action | Gates | Verification |` if missing.
    - Reverse support is part of every project. Run `python3 tools/reverse_gate.py detect-tools --project-root . --json` after writing `PROJECT.md` so stack detection uses the saved profile. Install its `missing_auto_installable` capabilities with `bash vendor/reverse-skill/skills/scripts/bootstrap-reverse.sh <capabilities>`, refresh the tool index, and rerun detection. Record installed capabilities, installation failures, and `missing_manual` capabilities under `## Verification` or `## Manual notes`; never claim an unavailable tool is ready. Tool bootstrap does not authorize probing a live target.
12. **Initialize memory:** Run `python3 tools/memory.py check --init`. Record durable environment facts discovered during setup (ports, seed commands, local service URLs, quirks) with `python3 tools/memory.py add --type environment ...`.
13. **Agent adapters + push gate:** Run `python3 tools/agents_setup.py install` so the same skills work in Claude Code (`.claude/skills` links), Codex and Devin (`AGENTS.md` + `.agents/skills`), and Antigravity (`AGENTS.md` + `.agents/skills` + `/emad-*` slash workflows in `.agents/workflows`). Then run `python3 tools/emad.py hooks install` (keeps any existing pre-push hook and runs it first). Run `python3 tools/security_gate.py --out emad-project/setup-evidence/00-security` once and report its result in plain English. Pre-existing critical/high findings go into ARCHITECTURE-HEALTH follow-ups, and the owner is told.
14. **Validate:** Run `python3 tools/validate_feature.py --project emad-project/PROJECT.md` and `python3 tools/emad.py status`. Fix every reported issue until `status` prints `READY`.
15. **Report to the owner in plain English:** what the project is made of (from ARCHITECTURE-HEALTH.md), the top missing items (FAIL/UNKNOWN rows) with one sentence each on why they matter, and what was verified. Then resume the calling orchestrator.

## Emad output and next step

**Integrated Helper — Project Bootstrap, Stack Profiles & Verification Setup.** Output: Verified emad-project/PROJECT.md, stack profiles, CODEBASE-MAP.md, INDEX.md, and project verification driver.

- **On pass:** Validate `emad-project/PROJECT.md` with `python3 tools/validate_feature.py --project emad-project/PROJECT.md`, then resume the calling orchestrator or start `emad-01-design`.
- **On gap/fail:** If a command cannot be discovered or run, record `not run (reason)` honestly and ask the user only for the missing command.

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
