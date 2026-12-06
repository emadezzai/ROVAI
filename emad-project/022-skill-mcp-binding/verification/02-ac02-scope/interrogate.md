# Interrogation Brief — 022 AC-02: Undeclared Tool Exposure

- Target check: Could an active skill trick `scopeTools` or `AgentTask` into exposing undeclared `mcp__<slug>__*` tools (e.g. `undeclared_secret_delete`) in either chat (`ask.ts`) or agent (`runtime.ts`) tool lists?
- Attack vectors tested:
  1. **Direct chat path (`ask.ts`):** `scopeTools(skill, [...applied.tools, ...mcpRegistry.toolDefs()])` calls `declaredMcpToolNames(skill)` which resolves ONLY `(serverId, tool.name)` pairs listed in `skill.requires.mcp` to `mcp__${slug}__${tool.name}`. Undeclared tools on the same connected server are dropped before `tools` are passed to `AgentTask` and `stream()`.
  2. **Agent catalog discovery (`runtime.ts`):** Pre-activation `tools` exposes ONLY `use_skill`, `read_skill_file` (when bundle files exist), and declared MCP tools; `AgentTask` step filtering removes undeclared `mcp__*` defs when `scopeTools(runtime.active, stepTools)` runs after `use_skill`.
  3. **Live execution check:** Verified in Playwright (`tests/integration/skills-mcp.test.ts`) that `fakeLLM.requests()` payload `.tools` contained all 4 declared Linear tools and excluded `mcp__linear__undeclared_secret_delete`.
- Verdict: PASS — undeclared MCP tools are unreachable during both pre-activation catalog and active skill execution.
