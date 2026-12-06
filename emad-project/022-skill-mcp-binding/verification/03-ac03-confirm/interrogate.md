# Interrogation Brief — 022 AC-03: Write Approval Bypass & Forged Sender

- Target check: Could a compromised web page / content script forge `MSG.SKILL_APPROVAL_RESPONSE` to auto-approve a mutating `mcp__*` call, or could `executor.ts` dispatch the write tool when the user clicks Skip or Stop?
- Attack vectors tested:
  1. **Forged content-script sender (`trust.ts` + `router` + `skills.ts`):** `SKILL_APPROVAL_RESPONSE` is intentionally omitted from `CONTENT_ALLOWLIST` in `ROVAI/src/shared/ipc/trust.ts` and rejected by sender validation in `handlers/skills.ts` + `approval.ts` (asserted in `tests/unit/skills-approval.test.ts` with `tab` sender returning `{ ok: false, code: 'forbidden' }`).
  2. **Decline (`skip`) / Abort (`stop`) paths:** Verified in both `tests/unit/skills-approval.test.ts` and live Chromium `tests/integration/skills-mcp.test.ts` that clicking `Skip` resolves `requestApproval` with `{ choice: 'skip' }`, returns `'User declined'` without calling `mcpRegistry.callTool` (`fakeMcp.calls()` stays empty of `create_issue`), and clicking `Stop` or aborting the `AbortSignal` rejects with `Aborted by user`.
- Verdict: PASS — content scripts cannot forge approval decisions and declined writes never reach the MCP server.
