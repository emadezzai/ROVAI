import { describe, it, expect } from 'vitest';
import { BUILTIN_SKILLS } from '../../src/shared/skills/builtins';
import { applySkill } from '../../src/shared/skills/registry';

const research = BUILTIN_SKILLS.find((s) => s.slug === 'research');

describe('/research deep research skill', () => {
  it('exists and is tools-scoped', () => {
    expect(research).toBeDefined();
    expect(research!.kind).toBe('tools');
    expect(research!.allowedTools).toContain('search_web');
    expect(research!.allowedTools).toContain('get_url_content');
  });

  it('all allowed tools are registered names', async () => {
    await import('../../src/background/tools/index'); // registers all tools
    const { list } = await import('../../src/background/tools/registry');
    const names = new Set(list().map((t) => t.name));
    for (const t of research!.allowedTools!) {
      expect(names.has(t), `tool "${t}" is registered`).toBe(true);
    }
  });

  it('restricts tools and injects the research protocol', () => {
    const all = [{ name: 'search_web' }, { name: 'download' }, { name: 'get_url_content' }];
    const out = applySkill(research!, {
      systemPrompt: 'BASE', question: 'EV market', tools: all, model: 'm',
    });
    expect(out.tools.map((t) => t.name).sort()).toEqual(['get_url_content', 'search_web']);
    expect(out.systemPrompt).toContain('Deep research protocol');
    expect(out.systemPrompt).toContain('BASE');
    expect(out.question).toContain('EV market');
  });
});
