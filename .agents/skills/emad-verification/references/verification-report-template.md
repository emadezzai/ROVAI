# 03-verification-report.md template

Write this unified verification, guard, and review report to `emad-project/NNN-slug/03-verification-report.md` during `emad-03-action` in concise English. Keep the table headers exact; `tools/validate_feature.py` parses them and verifies every evidence path exists on disk.

```markdown
# NNN slug — Verification, Quality & Final Review Report

Head: <commit SHA or working tree summary>
Baseline: <commit SHA or unavailable (reason)>
Environment: development | staging | production
Run date: YYYY-MM-DD

## Per-AC Verification Matrix

| AC | Required | Achieved | Status | Evidence | Notes |
|---|---|---|---|---|---|
| AC-01 | V3 | V3 | PASS | verification/01-ac01-ui-flow/screenshot.png; verification/01-ac01-ui-flow/run.log; verification/01-ac01-ui-flow/playwright-report.json | Persisted state verified after reload |
| AC-02 | V4 | V4 | PASS | verification/02-ac02-auth/run.log | Adversarial probe and negative test passed |

## Level Execution Details

- `AC-01`:
  - V1 Static: `<typecheck/lint/build command>` → exit 0 → `verification/01-ac01-ui-flow/run.log`
  - V2 Seam Test: `<test command>` → seen red then green → `verification/01-ac01-ui-flow/run.log`
  - V3 Live Surface & DB Proof: driven via `emad-verify-<app>` / `emad-live-testing` → `verification/01-ac01-ui-flow/screenshot.png`
  - V4 Adversarial: N/A (R2)

## Tests Added or Updated

Permanent project tests at the locations in `emad-project/TEST-MAP.md` (paths relative to the project root). Every AC passed at V2+ needs at least one row.

| AC | Type | Test file | Action |
|---|---|---|---|
| AC-01 | e2e | tests/e2e/orders-create.spec.ts | created |
| AC-02 | api | addons/sale_x/tests/test_order_api.py | updated |

## Guard, Anti-Bloat & Review Gates

| Gate | Skill | Verdict | Summary / Net Impact |
|---|---|---|---|
| Production Code Guard | `emad-clean-code-guard` | PASS | 0 SOLID/security/comment defects remaining |
| Anti-Bloat & YAGNI Review | `emad-ponytail` | PASS | `net: -N lines cut` (or `Lean already. Ship.`) |
| Test Quality Guard | `emad-test-guard` | PASS | Real behavioral assertions at seam; zero tautological mocks |
| Project Verifier Lifecycle | `emad-verification` | PASS | `.agents/skills/emad-verify-<app>/SKILL.md` updated and executed |
| Live Browser Testing | `emad-live-testing` | PASS / N/A | Screenshots visually inspected; 0 console/network errors |
| Adversarial & Blast Radius | `emad-interrogate` | PASS / N/A | Run-proven findings resolved; shared-code safety proven |
| Two-Axis Diff Review | `emad-code-review` | PASS | Standards: PASS; Spec: PASS |
| Independent Product Audit | `emad-review` | PASS | End-to-end wiring verified; all ACs Achieved >= Required |

## Blocked & Waived Items

- `BLOCKED`: <none, or exact missing prerequisite and manual reproduction steps>
- `WAIVED`: <none, or W-xx reference from `02-verification-plan.md`>

## Final Product Readiness Verdict

Verdict: `PRODUCTION READY` | `READY FOR REVIEW` | `FUNCTIONALLY COMPLETE WITH KNOWN LIMITATIONS` | `NOT READY`
```

Rules:
- `Achieved` is `V0` to `V5` or `-` when nothing ran.
- `PASS` requires `Achieved >= Required` and every path in `Evidence` (separated by `;`) to exist on disk relative to `emad-project/NNN-slug/`.
- Consolidates quality, live-testing, verification, code review, and final review into one single authoritative report to prevent duplicate files and token waste.
