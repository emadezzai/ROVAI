import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SkillAttribution } from '../../src/sidecar/components/SkillAttribution';
import { SkillSchema, type Skill } from '../../src/shared/skills/schema';

const sampleSkills: Skill[] = [
  SkillSchema.parse({
    id: 's1',
    slug: 'release-notes',
    name: 'Release notes',
    description: 'Write changelog release notes from a pull request or commit list.',
    instructions: 'Write release notes.',
    invocation: 'both',
  }),
  SkillSchema.parse({
    id: 's2',
    slug: 'summarize',
    name: 'Summarize',
    description: 'Summarize the current page into concise bullet points and takeaway.',
    instructions: 'Summarize.',
    invocation: 'both',
  }),
  SkillSchema.parse({
    id: 's3',
    slug: 'private-only',
    name: 'Private Only',
    description: 'Personal manual skill.',
    instructions: 'Manual.',
    invocation: 'user',
  }),
];

describe('014 T-04 — SkillAttribution and Change override menu', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('renders attribution line and Change menu with eligible alternatives and No skill', async () => {
    const onChangeSkill = vi.fn();
    const root = createRoot(container);
    root.render(
      <SkillAttribution
        attribution={{
          slug: 'release-notes',
          name: 'Release notes',
          reason: 'matched PR changelog',
          by: 'agent',
          status: 'active',
        }}
        skills={sampleSkills}
        onChangeSkill={onChangeSkill}
      />,
    );
    await vi.waitFor(() => {
      expect(container.textContent).toContain('Using skill');
    });
    expect(container.textContent).toContain('Release notes');

    const changeBtn = container.querySelector<HTMLButtonElement>('[data-testid="skill-change-btn"]');
    expect(changeBtn).not.toBeNull();
    changeBtn!.click();
    await vi.waitFor(() => {
      expect(container.textContent).toContain('Run this turn again with');
    });

    const menuText = container.textContent || '';
    expect(menuText).toContain('Summarize');
    expect(menuText).toContain('No skill');
    expect(menuText).not.toContain('Private Only');

    const noSkillBtn = container.querySelector<HTMLButtonElement>('[data-testid="skill-change-none"]');
    expect(noSkillBtn).not.toBeNull();
    noSkillBtn!.click();
    expect(onChangeSkill).toHaveBeenCalledWith(null);
    root.unmount();
  });

  it('renders warning banner when skill became unavailable mid-turn', async () => {
    const root = createRoot(container);
    root.render(
      <SkillAttribution
        attribution={{
          slug: 'release-notes',
          name: 'Release notes',
          by: 'agent',
          status: 'unavailable',
        }}
        skills={sampleSkills}
      />,
    );
    await vi.waitFor(() => {
      expect(container.textContent).toContain('Skill no longer available');
    });
    root.unmount();
  });
});
