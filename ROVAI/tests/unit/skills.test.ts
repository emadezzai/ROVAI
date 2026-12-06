import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { applySkill } from '../../src/shared/skills/registry';
import { SkillSchema } from '../../src/shared/skills/schema';
import { BUILTIN_SKILLS } from '../../src/shared/skills/builtins';
import { SlashMenu, filterSkills, splitSlashSections } from '../../src/sidecar/components/SlashMenu';

const base = {
  systemPrompt: 'BASE PROMPT',
  question: 'hello world',
  tools: [{ name: 'browser_act' }, { name: 'browser_read' }, { name: 'take_screenshot' }],
  model: 'MiniMax-M3',
};

describe('skills — applySkill', () => {
  it('prepends the skill instructions to the system prompt', () => {
    const skill = SkillSchema.parse({
      id: 's1',
      slug: 'egy',
      name: 'شرح بالعامية',
      instructions: 'اشرح بالعامية المصرية.',
    });
    const out = applySkill(skill, base);
    expect(out.systemPrompt.startsWith('## Active skill: شرح بالعامية')).toBe(true);
    expect(out.systemPrompt).toContain('اشرح بالعامية المصرية.');
    expect(out.systemPrompt).toContain('BASE PROMPT');
    expect(out.question).toBe('hello world');
    expect(out.tools).toHaveLength(3);
  });

  it('rewrites the user message via {{input}} template', () => {
    const skill = SkillSchema.parse({
      id: 's2',
      slug: 'tr',
      name: 'Translate',
      instructions: 'Translate.',
      userTemplate: 'Translate this:\n{{input}}',
    });
    expect(applySkill(skill, base).question).toBe('Translate this:\nhello world');
  });

  it('restricts tools for kind=tools', () => {
    const skill = SkillSchema.parse({
      id: 's3',
      slug: 'read',
      name: 'Reader',
      kind: 'tools',
      instructions: 'Read only.',
      allowedTools: ['browser_read'],
    });
    const out = applySkill(skill, base);
    expect(out.tools.map((t) => t.name)).toEqual(['browser_read']);
  });

  it('applies the model override', () => {
    const skill = SkillSchema.parse({
      id: 's4',
      slug: 'fast',
      name: 'Fast',
      instructions: 'x',
      model: 'MiniMax-M2.5-highspeed',
    });
    expect(applySkill(skill, base).model).toBe('MiniMax-M2.5-highspeed');
  });

  it('fills named args in instructions', () => {
    const skill = SkillSchema.parse({
      id: 's5',
      slug: 'tone',
      name: 'Tone',
      instructions: 'Rewrite in a {{tone}} tone.',
      args: [{ name: 'tone', label: 'Tone' }],
    });
    expect(applySkill(skill, base, { tone: 'formal' }).systemPrompt).toContain('formal tone');
  });
});

describe('skills — filterSkills', () => {
  it('ranks exact slug first, then prefix', () => {
    const list = filterSkills(BUILTIN_SKILLS, 'ex');
    expect(list.length).toBeGreaterThan(0);
    // "explain" and "extract" and "ex-egy" all start with ex
    expect(list.every((s) => s.slug.includes('ex') || s.name.toLowerCase().includes('ex'))).toBe(true);
  });

  it('excludes disabled skills', () => {
    const disabled = BUILTIN_SKILLS.map((s, i) => ({ ...s, enabled: i !== 0 }));
    const list = filterSkills(disabled, disabled[0].slug);
    expect(list.find((s) => s.id === disabled[0].id)).toBeUndefined();
  });

  it('caps results at 8', () => {
    expect(filterSkills(BUILTIN_SKILLS, '').length).toBeLessThanOrEqual(8);
  });

  it('excludes agent-only skills and renders SlashMenu without emoji', async () => {
    const agentOnly = SkillSchema.parse({
      id: 's-agent',
      slug: 'agent-secret',
      name: 'Agent Only',
      description: 'Runs only when the agent chooses it automatically.',
      instructions: 'Do work.',
      invocation: 'agent',
    });
    const manualOnly = SkillSchema.parse({
      id: 's-user',
      slug: 'manual-note',
      name: 'Manual Note',
      description: 'Only user can invoke.',
      instructions: 'Do manual work.',
      invocation: 'user',
    });
    const combined = [agentOnly, manualOnly, ...BUILTIN_SKILLS];
    expect(filterSkills(combined, 'agent-secret')).toHaveLength(0);
    expect(filterSkills(combined, 'manual-note').map((s) => s.slug)).toEqual(['manual-note']);

    const { recent, all } = splitSlashSections(combined, '', ['summarize']);
    expect(recent.map((s) => s.slug)).toEqual(['summarize']);
    expect(all.some((s) => s.slug === 'agent-secret')).toBe(false);

    const div = document.createElement('div');
    document.body.appendChild(div);
    const root = createRoot(div);
    root.render(
      React.createElement(SlashMenu, {
        query: '',
        skills: combined,
        recentSlugs: ['summarize'],
        activeIndex: 0,
        locale: 'en',
        onHover: () => {},
        onPick: () => {},
      }),
    );
    await vi.waitFor(() => {
      expect(div.textContent).toContain('Recent');
    });
    const text = div.textContent || '';
    expect(text).toContain('Recent');
    expect(text).toContain('All skills');
    expect(text).toContain('manual');
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false);
    root.unmount();
    div.remove();
  });

  it('shows "This site · host" first, drops siteOnly skills off-site, and filters by tabUrl', () => {
    const jira = SkillSchema.parse({
      id: 's-jira',
      slug: 'triage-jira',
      name: 'Triage Jira',
      description: 'Reads Jira tickets cleanly and classifies severity.',
      instructions: 'Inspect ticket.',
      matches: ['https://*.atlassian.net/browse/*'],
      siteOnly: true,
    });
    const global = SkillSchema.parse({
      id: 's-global',
      slug: 'explain',
      name: 'Explain',
      description: 'Explains anything on screen clearly and concisely.',
      instructions: 'Explain.',
    });

    const onSite = splitSlashSections([global, jira], '', [], 'https://acme.atlassian.net/browse/PLAT-1');
    expect(onSite.siteHere.map((s) => s.slug)).toEqual(['triage-jira']);
    expect(onSite.host).toBe('acme.atlassian.net');
    expect(onSite.ordered[0]?.slug).toBe('triage-jira');

    const offSite = splitSlashSections([global, jira], '', [], 'https://example.com/');
    expect(offSite.siteHere).toEqual([]);
    expect(offSite.ordered.map((s) => s.slug)).toEqual(['explain']);
  });
});
