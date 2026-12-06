# CONSTITUTION.md template

`emad-project/CONSTITUTION.md` is the project's non-negotiable rule set (the Spec-Kit "constitution" step). It is written once by `emad-setup`, ratified by the owner, and read at the start of every stage. Design, Plan and Action must not contradict it; a needed exception is an amendment the owner approves, never a silent deviation.

Draft it from `emad-project/STACK.json`, `ARCHITECTURE-HEALTH.md`, `PROJECT.md` and the code itself. Keep every article short, testable, and in plain English. Present the draft to the owner as a short list, ask one question ("Ratify as-is, or change anything?"), then set `Status: RATIFIED`. `tools/emad.py status` and `enter` refuse to proceed while it is not ratified.

```markdown
# CONSTITUTION — <project-name>

Status: DRAFT | RATIFIED
Ratified: YYYY-MM-DD by <owner>
Amendments: none

## Article I — Security (non-negotiable)

1. No secret in git. Secrets live in env vars / the platform secret store; `.env.example` lists names only.
2. Every data store enforces access on the server: <Supabase RLS on every public table | ORM permission checks | Odoo ACL + record rules>.
3. Admin/service credentials (e.g. Supabase `service_role`) never reach browser code.
4. `python3 tools/security_gate.py` must PASS before any push; findings are fixed or allowlisted with a written reason.
5. Production is read-only for agents. Verification writes go to: <local | staging project/database>.

## Article II — Verification (proof, not claims)

1. Every acceptance criterion is proven by evidence produced with `tools/evidence.py` (no hand-written logs).
2. Any screen change is proven by a real screenshot that was opened and inspected.
3. Any data change is proven by a before/after record snapshot (`db-proof.json`).
4. Tests are permanent project tests in the locations `emad-project/TEST-MAP.md` names: update the existing test or create one where the project's runner finds it. Never write throwaway verification scripts.
5. Verification runs against the live dev loop (`tools/devloop.py`). Packaging, installers, and app-bundle copies are release tasks only.
6. Work is not "done" until `python3 tools/emad.py finish <feature>` prints READY and the owner has seen `04-owner-proof.md`.

## Article III — Architecture (locked choices)

1. Stack: <exact frameworks/versions from STACK.json>. Adding a framework, database, or paid service needs an ADR and owner approval.
2. Data changes ship as migrations (<tool>); never hand-edit a shared database.
3. <Boundary rules, e.g. "Server Components fetch data; client components never import server-only modules".>

## Article IV — Quality

1. Smallest complete change (emad-ponytail); no placeholders, TODOs, or fake handlers.
2. Bugs are fixed test-first (failing regression test, then fix).
3. CI commands from PROJECT.md stay green: <lint, typecheck, test, build>.

## Article V — Communication with the owner

1. The owner may not read code. Every stage ends with plain-English status; every feature ends with `04-owner-proof.md`.
2. Ask the owner only for product decisions and approvals, never for facts the code can answer.
3. Never push, deploy, or touch a live external system without explicit owner approval.

## Learned Rules

<!-- Appended by `python3 tools/memory.py promote` when a lesson repeats. Each line: - L-NN: rule (source) -->
```
