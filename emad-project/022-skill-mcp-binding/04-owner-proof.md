# 022 skill-mcp-binding — Owner Proof

Status: READY

## What you asked for
Let skills declare the external MCP servers and tools they depend on, block runs cleanly with a lock card until required connections are ready, expose only declared tools to the model, and ask for explicit user confirmation before any write/mutating MCP call runs (with optional per-skill per-tool `"Don't ask again"` remembering).

## What changed
- Added `requires.mcp` server and tool read/write metadata schema to skills and sync bundles, while preserving MCP tool `annotations` (`readOnlyHint`) in `McpHttpClient` and `McpRegistry`.
- Built `mcp-requirements.ts` and updated `runtime.ts` + `handlers/chat/ask.ts` to reload persisted MCP servers, emit `SKILL_RUN_STATE` lock notifications before calling the LLM when required servers are missing or signed out, and scope model tool definitions strictly to declared tools.
- Added shared `approval.ts` gate + `executor.ts` enforcement so read tools run immediately, write tools render `ApprovalCard` with editable parameters, Skip/Stop actions, and `"Don't ask again"` persistence (never trusted from content scripts).
- Built `SkillConnections.tsx` (with missing-tool drift warnings and `#mcp?catalog=` deep link) in Options and `SkillLockCard.tsx` + `ApprovalCard` in Sidecar.

## See it yourself
- Missing-server Lock Card (`emad-project/022-skill-mcp-binding/verification/01-ac01-lock/screenshot.png`): shows `Missing MCP Lock` card with Connect, Re-run, and Dismiss buttons before any LLM request leaves the extension.
- Write Approval Card (`emad-project/022-skill-mcp-binding/verification/03-ac03-confirm/screenshot.png`): shows `Allow create_issue?`, inspected payload field `title: Follow-up Auth`, and the `"Don't ask again"` toggle.
- Options Connections & Drift (`emad-project/022-skill-mcp-binding/verification/06-ac06-drift/screenshot.png`): shows Linear connection status, per-tool `read`/`write` selectors, and the amber missing-tool warning for `removed_legacy_tool`.

## The proof
- Static & build: `npm run typecheck`, `npm run lint` (0 errors, 171 warnings), and `npm run build` exited 0.
- Unit & component tests: 8 Vitest files (38 tests, including unmodified `agent-loop-formal.test.ts`, `skills-approval.test.ts`, `skills-mcp.test.ts`, `skill-connections.test.tsx`, `chat-tool-loop.test.ts`, `router.test.ts`, `skills-catalog.test.ts`, `mcp-client.test.ts`) passed.
- Real Chromium MV3 E2E (`ROVAI/tests/integration/skills-mcp.test.ts` with local HTTP `fake-mcp.ts` and `fake-llm.ts`): passed in 4.8s across lock card, scoped read/write tools vs hidden undeclared tool, Skip/Approve+Remember, and pre-approved second run.
- Evidence integrity: all 6 verification folders (`01-ac01-lock`..`06-ac06-drift`) signed via `tools/evidence.py`.

## How to check it yourself
1. Open `ROVAI` in Chrome (`dist/`) and visit Extension Options `#skills` to bind an MCP server tool set under `Connected tools (MCP)`.
2. Activate a skill whose MCP server is missing or disconnected to inspect the inline lock card, then connect the server and approve or skip a write tool live.
3. Run `cd ROVAI && npx playwright test tests/integration/skills-mcp.test.ts --reporter=list`.

## Security
- `MSG.SKILL_APPROVAL_RESPONSE` is excluded from `CONTENT_ALLOWLIST` in `trust.ts` and validated against privileged extension senders in `approval.ts` / `handlers/skills.ts` so web pages or content scripts cannot forge write approvals.
- Undeclared MCP tools are stripped from both catalog tool lists and active-turn `scopeTools`, and scheduled/background runs never auto-approve mutating calls.

## Not verified / risks
- Live `chrome.alarms` end-to-end execution of AC-05 is covered at the `requestApproval` unit/gate boundary here and will run with the scheduler trigger in feature `018-scheduled-skills`.
