import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SkillSchema } from '../../src/shared/skills/schema';
import { SKILL_LIMITS } from '../../src/shared/skills/limits';
import { BUILTIN_SKILLS } from '../../src/shared/skills/builtins';
import { saveSkill, listSkills } from '../../src/shared/skills/registry';
import { idbClear, STORES } from '../../src/shared/storage/idb';
import { iconKey, SkillIcon } from '../../src/shared/ui/icons/skill-icons';

const EMOJI_RE = /\p{Extended_Pictographic}/u;

describe('014 T-01 — SkillSchema, limits, icons, and save validation', () => {
  beforeEach(async () => {
    await idbClear(STORES.skills);
  });

  it('parses a v0 skill record without invocation and maps emoji icon to doc-text', () => {
    const v0Record = {
      id: 'skill-legacy-1',
      slug: 'legacy-notes',
      name: 'Legacy Notes',
      description: 'Old skill created before 014 with an emoji icon.',
      icon: '📄',
      kind: 'prompt',
      instructions: 'Summarize notes.',
      builtin: false,
      enabled: true,
      scope: 'user',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    };

    const parsed = SkillSchema.parse(v0Record);
    expect(parsed.invocation).toBe('both');
    expect(parsed.icon).toBe('doc-text');
    expect(parsed.slug).toBe('legacy-notes');
  });

  it('allows description up to 1024 characters and rejects over 1024', () => {
    const ok = SkillSchema.safeParse({
      id: 's-1024',
      slug: 'long-desc',
      name: 'Long',
      description: 'a'.repeat(SKILL_LIMITS.DESCRIPTION_MAX),
      instructions: 'Do work.',
    });
    expect(ok.success).toBe(true);

    const tooLong = SkillSchema.safeParse({
      id: 's-1025',
      slug: 'too-long',
      name: 'Too Long',
      description: 'a'.repeat(SKILL_LIMITS.DESCRIPTION_MAX + 1),
      instructions: 'Do work.',
    });
    expect(tooLong.success).toBe(false);
  });

  it('maps unknown or emoji icons via iconKey() and keeps all built-ins free of emoji', () => {
    expect(iconKey('📄')).toBe('doc-text');
    expect(iconKey('✨')).toBe('doc-text');
    expect(iconKey('unknown-key')).toBe('doc-text');
    expect(iconKey('search')).toBe('search');

    for (const b of BUILTIN_SKILLS) {
      expect(EMOJI_RE.test(b.icon)).toBe(false);
      expect(b.description.trim().length).toBeGreaterThanOrEqual(SKILL_LIMITS.DESCRIPTION_MIN_AGENT);
    }
  });

  it('renders SkillIcon SVG without emoji text', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);
    const root = createRoot(div);
    root.render(React.createElement(SkillIcon, { k: '📄' }));
    await vi.waitFor(() => {
      expect(div.querySelector('svg')).not.toBeNull();
    });
    expect(EMOJI_RE.test(div.textContent || '')).toBe(false);
    root.unmount();
    div.remove();
  });

  it('blocks saving agent-eligible skill with description < 40 chars, but allows user-only skill', async () => {
    await expect(
      saveSkill({
        slug: 'short-both',
        name: 'Short Both',
        description: 'Too short',
        instructions: 'Run something.',
        invocation: 'both',
      }),
    ).rejects.toMatchObject({ code: 'skill-invalid', field: 'description' });

    const userOnly = await saveSkill({
      slug: 'short-user',
      name: 'Short User',
      description: 'Too short',
      instructions: 'Run something.',
      invocation: 'user',
    });
    expect(userOnly.invocation).toBe('user');
    const all = await listSkills();
    expect(all.some((s) => s.slug === 'short-user')).toBe(true);
  });
});
