import { describe, it, expect } from 'vitest';
import { checkRequirements, toolClass } from '../../src/background/skills/mcp-requirements';
import { SkillSchema } from '../../src/shared/skills/schema';
import type { McpServerState } from '../../src/background/mcp/registry';

describe('022 T-02 — MCP requirements check (missing/signIn/drift) & toolClass precedence', () => {
  it('detects missing servers, auth errors, optional requirements, and tool drift', () => {
    const skill = SkillSchema.parse({
      id: 'sk-lin',
      slug: 'triage-linear',
      name: 'Triage Linear',
      description: 'Reads and creates Linear issues using connected MCP server tools.',
      instructions: 'Triage issue.',
      requires: {
        mcp: [
          {
            serverId: 'srv-linear',
            catalogId: 'linear',
            tools: [{ name: 'get_issue' }, { name: 'removed_tool' }],
          },
          {
            serverId: 'srv-slack',
            catalogId: 'slack',
            tools: [{ name: 'post_message' }],
            optional: true,
          },
        ],
      },
    });

    // Missing required server -> not ok
    const missingRes = checkRequirements(skill, []);
    expect(missingRes.ok).toBe(false);
    expect(missingRes.missing.some((m) => m.serverId === 'srv-linear')).toBe(true);

    // Sign-in required (HTTP 401)
    const authRes = checkRequirements(skill, [
      {
        id: 'srv-linear',
        slug: 'linear',
        name: 'Linear',
        url: 'https://mcp.linear.app',
        transport: 'http',
        enabled: true,
        connected: false,
        lastError: 'HTTP 401 unauthorized',
        tools: [],
      },
    ]);
    expect(authRes.ok).toBe(false);
    expect(authRes.signIn).toEqual(['Linear']);

    // Connected with drift (removed_tool missing, optional slack absent -> ok: true with drift warning)
    const servers: McpServerState[] = [
      {
        id: 'srv-linear',
        slug: 'linear',
        name: 'Linear',
        url: 'https://mcp.linear.app',
        transport: 'http',
        enabled: true,
        connected: true,
        tools: [{ name: 'get_issue', annotations: { readOnlyHint: true } }],
      },
    ];
    const driftRes = checkRequirements(skill, servers);
    expect(driftRes.ok).toBe(true);
    expect(driftRes.drift).toEqual([{ serverId: 'srv-linear', serverName: 'Linear', tool: 'removed_tool' }]);
  });

  it('computes toolClass with author > readOnlyHint > write default precedence', () => {
    expect(toolClass('read', 'create_issue', { destructiveHint: true })).toBe('read');
    expect(toolClass('write', 'get_issue', { readOnlyHint: true })).toBe('write');
    expect(toolClass(undefined, 'get_issue', { readOnlyHint: true })).toBe('read');
    expect(toolClass(undefined, 'mystery_tool', {})).toBe('write');
  });
});
