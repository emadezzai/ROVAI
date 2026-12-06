# 022 skill-mcp-binding — feature design

- Feature ID: 022 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: 014 (skill resolution, tool scoping)
- UI impact: YES — Options › Skills › Details "Connections", Sidecar pre-run lock + write confirmation
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference only.

## 1. Baseline (verified 2026-11-24)
- MCP servers managed by `background/mcp/registry.ts`, settings UI `options/sections/Mcp.tsx`, catalog `shared/mcp/catalog.ts`; remote HTTP/SSE only (stdio rejected in `background/handlers/mcp.ts`).
- Skills restrict tools via `allowedTools` (names) only; no notion of which server a tool comes from, and no check that it exists.
- No per-call confirmation for MCP write tools.

## 2. Scope
In: `requires.mcp[]` per skill (server id + tools + read/write class); pre-run connection check with Connect/Run without; tool scoping to declared tools; write confirmation card with payload fields; "don't ask again" per skill+tool; drift detection when server tool list changes.
Out: hosting MCP servers; stdio.

## 3. User journeys
- UJ-1 Author adds Linear with three tools; marks create_issue as write.
- UJ-2 Another user runs /file-bug without Linear → lock card → Connect Linear (opens MCP settings with catalog entry) → returns and runs.
- UJ-3 Agent prepares create_issue → confirmation shows fields → Create.

## 4. Flow
```mermaid
flowchart TD
  S[skill start] --> C{all required servers connected?}
  C -->|no, optional off| L[lock card: Connect / Run without]
  C -->|yes| T[tools = declared tools ∩ server tools]
  T --> R[run]
  R --> W{tool class write?}
  W -->|yes, not pre-approved| CF[confirmation card]
  CF -->|approve| X[call tool]
  W -->|read| X
  X --> R
```

## 5. UI / UX
1. Connections table: server (name + endpoint mono), status (Connected / Needs sign-in / Not added / Error), tool tags `name · read|write` (write tags with warning border), row menu; option "run without and say what was skipped".
2. Lock card in the chat body, not a modal: what is needed, why, Connect (primary) / Run without.
3. Activity rows prefix server name; write confirmation shows destination fields as key-value, duplicate check result, Create / Edit fields / Cancel, per-skill "Don't ask again".

| State | Options | Sidecar |
|---|---|---|
| Loading | Status column "Checking…" per row | Pre-run check ≤1 s, attribution "Checking connections" |
| Empty | "No connections. This skill uses only the browser." | — |
| Populated | Table | Activity + confirmations |
| Pending | Add connection picker lists configured servers first, then catalog | Confirmation waiting; Stop enabled |
| Validation | Tool not offered by server → inline error with available list | Edit fields validates required fields |
| Failure | Server unreachable → status Error + retry | Tool removed → banner; server error → activity row failed with message |
| Locked | Server needs sign-in → status + Sign in | Lock card |
| Keyboard | Table rows, tag chips removable with `Del` | `↵` confirm, `esc` cancel |

## 6. Business rules
- R1 During a skill turn, MCP tools exposed = declared tools only; undeclared MCP tools are hidden even if connected.
- R2 Tool class: author marks read/write; unknown defaults to write. Write calls confirm unless the user ticked "Don't ask again" for that skill+tool.
- R3 Scheduled runs (018) never auto-approve a write unless pre-approved.
- R4 Server tool list is re-fetched at run start; declared tools missing → drift banner and run continues without them (or stops if not optional).
- R5 Connect deep-links to Options › MCP servers with the catalog entry prefilled; returning to the panel resumes the same request.

## 7. Data
- `SkillSchema.requires.mcp: {serverId, catalogId?, tools: {name, class:'read'|'write'}[], optional: boolean}[]`.
- `skills.preApproved: Record<skillId, string[]>` in `chrome.storage.local`.

## 8. Acceptance criteria
AC-01: Given a skill requiring Linear When Linear is not added and optional is off Then the lock card shows and nothing runs
AC-02: Given Linear connected with 12 tools When the skill runs Then only the 3 declared tools are exposed to the model
AC-03: Given create_issue marked write When the agent calls it Then the confirmation card shows the fields and the call waits for approval
AC-04: Given "Don't ask again" ticked When create_issue is called in a later run of the same skill Then no confirmation shows
AC-05: Given a scheduled run without pre-approval When a write tool is called Then the run waits for approval and Results shows Review
AC-06: Given the server dropped a declared tool When the skill starts Then the drift banner shows
