# Emad verification scale

The scale answers one question per acceptance criterion (AC): how strong is the evidence that it works? Levels are cumulative. The achieved level of an AC is the highest level n whose evidence exists, provided every lower level is PASS or recorded `N/A(reason)`.

The scale is Emad policy. It synthesizes pstack's "How sure are you" ladder (`emad-blast-radius`), the unit, live and perf verification blocks of the multi-phase plan playbook, the proof standards of `emad-create-verification-skill`, adversarial review (`emad-interrogate`), and formal verification (`emad-create-formal-verification-skill`, `emad-statechart`). Thresholds and names are Emad's.

## Levels

| Level | Name | The level is reached when | Typical evidence |
|---|---|---|---|
| V0 | Claim | Only code reading, summaries, "should work" or an inferred result. Equals rungs 1 to 3 of the blast-radius ladder (said so, pointed at a line, argued it cannot fail). Never acceptable as a final level for any AC. | none |
| V1 | Static | Build, typecheck, lint and import or dependency-API checks pass at the head, and dead symbols were checked. | command, exit status, output saved under `evidence/logs/` |
| V2 | Behavior | Tests at a stable public seam assert behavior users or callers can observe. Each new or changed test was seen failing against the broken behavior (red) and passing at the head (green). Equals rung 4 (you ran it). | test command, red output, green output |
| V3 | Real surface | The real application was driven through its real entry point as a user or caller would (browser, CLI or PTY, HTTP, service). The action and the resulting state were captured, the state was read back (reload, server read or DB read), side effects were checked, and the evidence survives cleanup. Equals rung 5. | driver command, screenshots, transcripts, response bodies, read-back output |
| V4 | Adversarial | Independent adversaries (not the author; a different model family when available; each with a distinct attack brief) tried to break the change. Every surviving finding was proven by a run, fixed, and re-verified at the new head. When the AC changes existing behavior, a regression lane ran the same driver against the baseline and the head. | `emad-interrogate` report with run proofs, baseline-versus-head comparison |
| V5 | Formal or exhaustive | A model checker, proof, or exhaustive or property check over a stated bound shows the property holds, and the same check was seen failing on a deliberately broken variant. | spec and config, tool output, the stated bounds, the broken-variant failure |

## Risk class to required level

Pick the highest class that applies to the AC.

| Class | The AC concerns | Minimum required level |
|---|---|---|
| R0 | No runtime behavior change: documentation, comments, formatting, non-runtime configuration | V1 |
| R1 | Internal behavior with no user-reachable surface change | V2 |
| R2 | Any behavior a user or caller can reach (UI, CLI, API, job output) | V3 |
| R3 | High blast radius: authentication, permissions, tenancy, money, data loss or migration, a public contract, a security boundary, shared code with many callers | V4 |
| R4 | Concurrency, state machines, protocols or parsers, idempotency or retry correctness, irreversible operations | V5 (V4 evidence also required) |

Plan may raise a required level above its class minimum. Nobody lowers it below the class minimum without a user waiver.

## Gates that sit beside the levels

- **Perf gate.** An AC with a performance claim records a baseline, a measurement, and the verdict from `emad-benchmark-checklist`. A regression is gated on both sides: a change that is not a regression on the metric it targets must also not regress the metrics it does not target. No number is reported without `explain-the-number`.
- **Regression lane.** An AC that changes existing behavior needs the same driver run on the baseline (before) and the head (after). Without a baseline, record `baseline: unavailable (reason)`.
- **Environment gate.** Inherited from `emad-live-testing`: production is write-blocked. A write flow on production cannot reach V3; record BLOCKED, never PASS.
- **Independence flags.** If a subagent facility or a second model family was unavailable, the V4 row carries `single-agent` or `single-family` and the report says so. The flag is honest, not a failure.

## Statuses

`PASS` (achieved level meets the required level), `FAIL`, `BLOCKED(reason)` (the environment cannot run the check; name the missing prerequisite), `WAIVED:W-xx` (the user accepted a lower level in a recorded waiver).

## Waivers

Only the user waives. A waiver row in `02-verification-plan.md` names the AC, the required level, the accepted level, the reason and the date. A decision to lower a level that was never recorded is a defect, not a waiver.

## Proof standards (apply at every level)

- Drive the real user path, not internal setters or test-only endpoints.
- Capture the action and the resulting state, not only the final screen.
- Verify side effects (files written, rows inserted, messages sent) alongside what is visible.
- Mock only where a production boundary already isolates the external system. Never mock your own code to make a check pass.
- When verification fails, suspect the observation method before suspecting the system, then fix the real cause.
- Prefer a deterministic script that re-runs the comparison over a one-time look. Keep its output as an artifact a reviewer can re-run.
- Evidence is a path to an artifact, never a paragraph. An assertion without a path is V0.
