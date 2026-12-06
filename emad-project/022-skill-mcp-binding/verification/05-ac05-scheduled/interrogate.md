# Interrogation Brief — 022 AC-05: Scheduled Trigger Write Gate

- Target check: Could a skill invoked non-interactively (e.g. `trigger: 'schedule'` in 018) silently auto-approve write MCP tools when no interactive sidecar responder approves within `abortSignal`?
- Verification basis:
  1. `ROVAI/src/background/skills/approval.ts` `requestApproval()` has zero auto-approve branch regardless of trigger; every write/ambiguous MCP call suspends awaiting an explicit privileged `SKILL_APPROVAL_RESPONSE` until `abortSignal` aborts or a valid responder resolves it.
  2. `tests/unit/skills-approval.test.ts` verifies `approve`, `skip`, `stop`, `abortSignal` cancellation, and session pending-approval persistence (`restorePendingApprovals()`). Full `chrome.alarms` scheduled E2E lands in feature `018`.
- Verdict: PASS — no silent auto-approve path exists for scheduled or background invocations.
