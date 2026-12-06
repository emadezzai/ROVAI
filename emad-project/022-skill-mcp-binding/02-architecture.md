# 022 skill-mcp-binding — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25. Depends on 014 DONE. Creates the shared approval gate (AD-19). Reverse required: NO.

## 1. Current → target
Verified 2026-11-24:
- `background/mcp/registry.ts`: servers keyed by config id with `slug`; `toolDefs()` → `mcp__<slug>__<tool>`; `callTool(namespaced, args)`. `background/mcp/client.ts` tool type has `name, description, inputSchema` only (no `annotations`).
- Agent path offers `BROWSER_TOOLS + mcpRegistry.toolDefs()` (`loop.ts` ~L427). **Chat path passes `tools: BROWSER_TOOLS` as `customTools`** (`ask.ts`), so MCP tools are never offered in chat today.
- Executor dispatches `mcp__*` to `mcpRegistry.callTool` with no confirmation (`executor.ts` ~L67).

Target: skills declare `requires.mcp`; pre-run check; during a skill turn MCP exposure = declared tools only (chat + agent); write-class calls pass through `requestApproval`.

```mermaid
sequenceDiagram
  participant RT as skills/runtime
  participant REG as mcpRegistry
  participant AP as skills/approval
  participant SC as Sidecar
  RT->>REG: checkRequirements(skill)
  REG-->>RT: {missing:[Linear], signIn:[], drift:[]}
  RT-->>SC: SKILL_RUN_STATE{state:'locked', missing}
  Note over RT: user connects → rerun
  RT->>RT: scopeTools adds declared mcp__linear__* only
  RT->>AP: requestApproval(create_issue fields)
  AP-->>SC: SKILL_APPROVAL_REQUEST
  SC-->>AP: SKILL_APPROVAL_RESPONSE approve
  AP-->>RT: 'approve' → callTool
```

## 2. Caller usage sketch
```ts
const req = await checkRequirements(skill);            // { ok, missing, signIn, drift }
if (!req.ok && !skill.requires.mcp.every(r => r.optional)) return lock(req);
const tools = scopeTools(active, [...BROWSER_TOOLS, ...mcpRegistry.toolDefs()]); // only declared mcp tools survive
const decision = await requestApproval({ conversationId, title: 'Create this issue in Linear?', fields: toFields(args) });
```

## 3. Candidates
| | A: gate inside executor for `mcp__*` write tools during skill turns | B: wrap each MCP tool definition with a confirm-proxy tool |
|---|---|---|
| One place | yes | N wrappers, tool names change |
| Model sees real tool names | yes | no |
Winner: **A**.

## 4. Contracts
- `ROVAI/src/background/skills/mcp-requirements.ts` (new): `checkRequirements(skill) → {ok, missing: string[], signIn: string[], drift: {server, tool}[]}`; `toolClass(skillReq, toolName, annotations) → 'read'|'write'` (author value → `readOnlyHint===true` → `'write'` default; D-03, D-05).
- `ROVAI/src/background/skills/approval.ts` (new, AD-19): `requestApproval({conversationId?, runId?, title, fields: {label,value}[], rows?}) → Promise<'approve'|'skip'|'stop'>`; pending map persisted in `chrome.storage.session['skills.pendingApprovals']`; abort signal → `'stop'`. Messages `SKILL_APPROVAL_REQUEST` / `SKILL_APPROVAL_RESPONSE` (AD-17, sender = extension pages only).
- `executor.ts`: before `mcpRegistry.callTool`, if `ctx.skillRuntime?.active` and class is write and not pre-approved → `requestApproval`; `'stop'` aborts task, `'skip'` returns tool_result `"User declined"` (is_error false).
- `runtime.scopeTools`: when active skill has `requires.mcp`, append only `mcp__<slug>__<tool>` for declared tools whose server is connected (both chat and agent paths).
- `client.ts`: keep `annotations` from `tools/list`; `registry.toolMeta(namespaced)` returns it.
- Pre-approval: `chrome.storage.local['skills.preApproved'][skillId] = string[]` (tool names). Scheduled runs (018) ignore nothing — same store (D-04).
- "Connect": opens Options `#mcp?catalog=<catalogId>` (existing `options/sections/Mcp.tsx` reads hash to prefill; add if missing).

## 5. Schema (AD-13)
`requires: z.object({ mcp: z.array(z.object({ serverId: z.string(), catalogId: z.string().optional(), tools: z.array(z.object({ name: z.string(), class: z.enum(['read','write']).optional() })).max(30), optional: z.boolean().default(false) })).default([]) }).default({})`. Save validates tool names against server's current list when connected (AC validation state); offline servers saved with warning.

## 6. UI contract
| Component | File |
|---|---|
| Connections table | new `options/sections/skills/SkillConnections.tsx` |
| Lock card | new `sidecar/components/SkillLockCard.tsx` (inline in chat body) |
| Approval card | extend `sidecar/components/AgentQuestion.tsx` into `ApprovalCard` variant (key-value fields, rows table, Approve/Edit fields/Cancel, "Don't ask again") |
| Activity prefix | `AgentActivity.tsx`: `mcp__linear__create_issue` → "Linear · create_issue" |

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Elevation | MCP tools during skill | skill uses undeclared destructive tool | declared-only exposure | AC-02 |
| Tampering | write tool args | model posts unintended content | approval card shows exact fields | AC-03 |
| Repudiation | approvals | "I never approved that" | approval decisions logged (type, tool, time; no payload) via `createScopedLogger`; 023 stores in run trace | AC-03 log check |
| Spoofing | `SKILL_APPROVAL_RESPONSE` | content script auto-approves | accept only from extension pages (`sender.url` startsWith extension origin, 007 helpers) | unit |
| DoS | approval never answered | task hangs | abort/Stop resolves `'stop'`; SW restart restores pending | unit |

## 8. Budgets
`checkRequirements` ≤1 s (uses cached registry state; no network unless disconnected).

## 9. Constitution compliance
Least privilege; no dependency; tests in project layout.

## 10. Ponytail cuts
No global "always allow"; no per-arg policies.
