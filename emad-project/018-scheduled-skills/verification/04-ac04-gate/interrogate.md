# Interrogate Log — AC-04 Unattended Approval Gate (`018-scheduled-skills`)

## Adversarial Probe: Unattended Scheduled Execution Bypassing Human Consent
1. **No Auto-Approve in Background Mode:** `workflow.ts` clears per-step abort timers before `askApproval(...)` and invokes `markScheduledRunWaitingApproval(runId, aprId, skill.name, title)` when `trigger === 'schedule'`. Neither `preApproved` shortcuts nor background timeouts approve write/publish gates automatically.
2. **Physical Post-Gate Isolation:** Verified in `skills-schedule.test.ts` against a real HTTP server spy (`/post-gate-clicked`) that `clickedCount() === 0` while the run sits in `status: 'waiting'` inside Sidecar `Results`, and executes only after the human clicks `Review` -> `Approve` on `ApprovalCard`.

## Result
PASS — Write gates halt background runs safely in `waiting` state until explicit user approval.
