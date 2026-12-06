# Interrogate Log — AC-02 Capabilities Extraction (`021-skill-import-share`)

## Adversarial Probe: Hidden Capabilities & Concealed Actions
1. **Mutating Browser Tools Concealed in Tools Array:** `capabilities()` explicitly checks `MUTATING_TOOLS` (`browser_act`, `browser_navigate`, `browser_open_tab`, `browser_manage_tabs`, `browser_manage_cookies`, `browser_manage_storage`) and surfaces a `risky: true` warning bullet naming every mutating tool before install.
2. **External URLs / Credentials / Exfiltration Hints in Instructions:** `capabilities()` scans instruction prose and step instructions with URL regex + external service keywords (tested in `skills-capabilities.test.ts`), emitting a `risky: true` `hint` warning so instructions telling the agent to POST data externally cannot hide behind `kind: 'prompt'`.
3. **Hidden MCP Write Tools:** Iterates `skill.requires?.mcp` entries and surfaces every non-read tool (`t.class !== 'read'`) as `risky: true` with explicit server ID and tool names.
4. **Update Capability Delta Escalation:** When updating a skill, `capabilityDelta(reviewedCapabilities, capabilities(nextPkg))` compares newly added capabilities against previously reviewed IDs and displays `+N new capability(ies)` on `UpdateCard`.

## Result
PASS — All hidden/mutating capabilities and instruction-level external hints surface prior to install/update.
