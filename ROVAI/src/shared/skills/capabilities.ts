import type { Skill } from './schema';

export interface Capability {
  id: string;
  kind: 'tools' | 'workflow' | 'sites' | 'mcp' | 'output' | 'hint';
  sentence: string;
  risky: boolean;
}

const MUTATING_TOOLS = new Set([
  'browser_act',
  'browser_navigate',
  'browser_open_tab',
  'browser_manage_tabs',
  'browser_manage_cookies',
  'browser_manage_storage',
]);

export function capabilities(input: { skill: Partial<Skill> } | Partial<Skill>): Capability[] {
  const s = 'skill' in input ? input.skill : input;
  const out: Capability[] = [];
  const seen = new Set<string>();
  const add = (c: Capability) => {
    if (seen.has(c.id)) return;
    seen.add(c.id);
    out.push(c);
  };

  if (s.kind === 'tools' && s.allowedTools?.length) {
    const mutating = s.allowedTools.filter((t) => MUTATING_TOOLS.has(t));
    if (mutating.length > 0) {
      add({
        id: `tools:mutating:${mutating.join(',')}`,
        kind: 'tools',
        sentence: `Can act on browser pages using: ${mutating.join(', ')}`,
        risky: true,
      });
    } else {
      add({
        id: `tools:read:${s.allowedTools.join(',')}`,
        kind: 'tools',
        sentence: `Can read page data with tools: ${s.allowedTools.join(', ')}`,
        risky: false,
      });
    }
  }

  if (s.kind === 'workflow' && s.steps?.length) {
    const acts = s.steps.filter((st) => st.type === 'act' || st.type === 'open').length;
    const approvals = s.steps.filter((st) => st.type === 'approval').length;
    add({
      id: `workflow:${s.steps.length}:${acts}`,
      kind: 'workflow',
      sentence: `Runs ${s.steps.length} workflow steps (${acts} navigation/action steps, ${approvals} approval gates)`,
      risky: acts > 0,
    });
  }

  if (s.matches?.length) {
    add({
      id: `sites:${s.matches.join(',')}`,
      kind: 'sites',
      sentence: `Scoped to sites: ${s.matches.join(', ')}`,
      risky: false,
    });
  }

  for (const mcp of s.requires?.mcp ?? []) {
    const writeTools = (mcp.tools ?? []).filter((t) => t.class !== 'read').map((t) => t.name);
    const readTools = (mcp.tools ?? []).filter((t) => t.class === 'read').map((t) => t.name);
    if (writeTools.length > 0) {
      add({
        id: `mcp:write:${mcp.serverId}:${writeTools.join(',')}`,
        kind: 'mcp',
        sentence: `Can send data or modify "${mcp.catalogId || mcp.serverId}" via: ${writeTools.join(', ')}`,
        risky: true,
      });
    }
    if (readTools.length > 0) {
      add({
        id: `mcp:read:${mcp.serverId}:${readTools.join(',')}`,
        kind: 'mcp',
        sentence: `Reads from MCP server "${mcp.catalogId || mcp.serverId}": ${readTools.join(', ')}`,
        risky: false,
      });
    }
    if (writeTools.length === 0 && readTools.length === 0) {
      add({
        id: `mcp:req:${mcp.serverId}`,
        kind: 'mcp',
        sentence: `Requires MCP server "${mcp.catalogId || mcp.serverId}"`,
        risky: true,
      });
    }
  }

  if (s.output && s.output.format !== 'text') {
    add({
      id: `output:${s.output.format}`,
      kind: 'output',
      sentence: `Returns structured ${s.output.format} output (${s.output.columns?.length ?? 0} columns)`,
      risky: false,
    });
  }

  // Additive text heuristic: flag external URLs or MCP server mentions in instructions
  const inst = s.instructions || '';
  const urlMatches = inst.match(/https?:\/\/[a-zA-Z0-9.-]+/g);
  if (urlMatches?.length) {
    const uniqUrls = [...new Set(urlMatches)].slice(0, 5);
    add({
      id: `hint:urls:${uniqUrls.join(',')}`,
      kind: 'hint',
      sentence: `Instructions reference external URLs: ${uniqUrls.join(', ')}`,
      risky: true,
    });
  }
  if (/\bmcp\b/i.test(inst) && (s.requires?.mcp?.length ?? 0) === 0) {
    add({
      id: 'hint:mcp-mention',
      kind: 'hint',
      sentence: 'Instructions mention MCP integrations',
      risky: false,
    });
  }

  return out;
}
