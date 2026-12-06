import { describe, it, expect } from 'vitest';
import { fromSkillMd, toSkillMd } from '../../src/shared/skills/frontmatter';
import { SkillSchema } from '../../src/shared/skills/schema';

describe('019 T-01 — SKILL.md YAML frontmatter round-trip', () => {
  it('round-trips scalar and folded multi-line fields cleanly without yaml dep', () => {
    const skill = SkillSchema.parse({
      id: 'sk-1',
      slug: 'brand-copy',
      name: 'Brand Copy',
      description: 'Checks draft against:\nline one\nand line two.',
      invocation: 'user',
      kind: 'tools',
      model: 'MiniMax-M3',
      instructions: '# Rules\nAlways cite `references/banned-terms.csv`.',
    });

    const md = toSkillMd(skill);
    expect(md).toContain('description: >-');
    const parsed = fromSkillMd(md);
    expect(parsed.name).toBe('Brand Copy');
    expect(parsed.slug).toBe('brand-copy');
    expect(parsed.invocation).toBe('user');
    expect(parsed.kind).toBe('tools');
    expect(parsed.model).toBe('MiniMax-M3');
    expect(parsed.description).toContain('line one');
    expect(parsed.body).toBe('# Rules\nAlways cite `references/banned-terms.csv`.');
  });
});
