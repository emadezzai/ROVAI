import { describe, it, expect } from 'vitest';
import { capabilities } from '../../src/shared/skills/capabilities';
import { capabilityDelta, lineDiff } from '../../src/shared/skills/diff';
import { SkillSchema } from '../../src/shared/skills/schema';

describe('021 T-04 — lineDiff & capabilityDelta', () => {
  it('AC-04: diffs SKILL.md lines and detects added write MCP capability', () => {
    const diff = lineDiff('line1\nold line\nline3', 'line1\nnew line\nline3');
    expect(diff.some((d) => d.kind === 'del' && d.text === 'old line')).toBe(true);
    expect(diff.some((d) => d.kind === 'add' && d.text === 'new line')).toBe(true);

    const base = SkillSchema.parse({ id: '1', slug: 's', name: 'S', instructions: 'Hi' });
    const updated = SkillSchema.parse({
      id: '1',
      slug: 's',
      name: 'S',
      instructions: 'Hi',
      requires: { mcp: [{ serverId: 'slack', tools: [{ name: 'post_message', class: 'write' }] }] },
    });
    const delta = capabilityDelta(
      capabilities(base).map((c) => c.id),
      capabilities(updated),
    );
    expect(delta.some((c) => c.kind === 'mcp' && c.risky)).toBe(true);
  });
});
