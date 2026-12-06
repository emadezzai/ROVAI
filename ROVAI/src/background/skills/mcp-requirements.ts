import type { McpToolAnnotations } from '../mcp/client';
import { mcpRegistry, type McpServerState } from '../mcp/registry';
import type { Skill } from '../../shared/skills/schema';

export interface MissingMcpRequirement {
  serverId: string;
  catalogId?: string;
  optional: boolean;
}

export interface DriftMcpTool {
  serverId: string;
  serverName: string;
  tool: string;
}

export interface RequirementsCheckResult {
  ok: boolean;
  missing: MissingMcpRequirement[];
  signIn: string[];
  drift: DriftMcpTool[];
}

export function checkRequirements(
  skill: Pick<Skill, 'requires'>,
  servers: McpServerState[] = mcpRegistry.getServers(),
): RequirementsCheckResult {
  const reqs = skill.requires?.mcp ?? [];
  if (reqs.length === 0) {
    return { ok: true, missing: [], signIn: [], drift: [] };
  }

  const missing: MissingMcpRequirement[] = [];
  const signIn: string[] = [];
  const drift: DriftMcpTool[] = [];

  for (const req of reqs) {
    const server = servers.find(
      (s) => s.id === req.serverId || s.slug === req.serverId || s.name.toLowerCase() === req.serverId.toLowerCase(),
    );
    if (!server || !server.enabled) {
      missing.push({ serverId: req.serverId, catalogId: req.catalogId, optional: Boolean(req.optional) });
      continue;
    }
    if (!server.connected) {
      const err = (server.lastError || '').toLowerCase();
      if (err.includes('401') || err.includes('403') || err.includes('auth') || err.includes('token')) {
        signIn.push(server.name);
      } else {
        missing.push({ serverId: req.serverId, catalogId: req.catalogId, optional: Boolean(req.optional) });
      }
      continue;
    }
    const available = new Set(server.tools.map((t) => t.name));
    for (const declared of req.tools ?? []) {
      if (!available.has(declared.name)) {
        drift.push({ serverId: server.id, serverName: server.name, tool: declared.name });
      }
    }
  }

  const blockingMissing = missing.some((m) => !m.optional);
  const blockingSignIn = signIn.length > 0;
  return {
    ok: !blockingMissing && !blockingSignIn,
    missing,
    signIn,
    drift,
  };
}

/** Precedence (D-03): author override -> MCP readOnlyHint === true -> 'write' default. */
export function toolClass(
  authorClass: 'read' | 'write' | undefined,
  _toolName: string,
  annotations?: McpToolAnnotations,
): 'read' | 'write' {
  if (authorClass === 'read' || authorClass === 'write') return authorClass;
  if (annotations?.readOnlyHint === true) return 'read';
  return 'write';
}
