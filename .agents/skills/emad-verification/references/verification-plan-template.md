# 02-verification-plan.md template

Write this file to `emad-project/NNN-slug/02-verification-plan.md` in concise English. Keep the table headers and IDs exact; `tools/validate_feature.py` parses them.

```markdown
# NNN slug — Verification Plan

Status: DRAFT | CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development | staging | production — Decision ref: `01-interview-decisions.md` (D-xx)

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Drive real user flow and read back persisted state after reload | emad-verify-<app> / emad-live-testing | verification/01-ac01-ui-flow/screenshot.png; verification/01-ac01-ui-flow/run.log; verification/01-ac01-ui-flow/playwright-report.json |
| AC-02 | R3 | V4 | Negative path + adversarial check: reject unauthorized self-approval | emad-interrogate + API test | verification/02-ac02-auth/run.log |

Every row covers one `AC-NN` from `<NNN>-<slug>-design.md`. The `Evidence` column lists the relative artifact paths inside the feature folder created automatically during `emad-03-action`.

## Risk Rationale

- `AC-01` → `R2`: <concise reason referencing D-xx>
- `AC-02` → `R3`: <concise reason>

## Side Gates

| AC | Gate | Detail |
|---|---|---|
| AC-01 | regression | Run same V3 driver on baseline and head |
| AC-03 | perf | Metric, baseline, target threshold, and benchmark vetting |

## Verification Infrastructure Lifecycle

- Project verification skill: `.agents/skills/emad-verify-<app>/SKILL.md` (existing | auto-created/updated in Action)
- Seed data & test account: <source>
- Known environment limits: <expected BLOCKED prerequisites, if any>

## Waivers

| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
```

Rules:
- Every `AC-NN` in the feature design appears once in the matrix.
- `Required` is never below the class minimum in `verification-scale.md`.
- Waiver rows are added only when explicitly approved by the user with a date.
- Set Status to `CONFIRMED` once finalized; `emad-03-action` executes against the confirmed plan.
