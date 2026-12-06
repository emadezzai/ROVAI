import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { PinnedSkills } from '../../src/ntp/components/PinnedSkills';
import { SkillSchema } from '../../src/shared/skills/schema';
import { MSG } from '../../src/shared/ipc/types';

describe('017 T-04 — NTP PinnedSkills row', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('stays hidden when no skills are pinned to NTP and renders up to 6 clickable pills otherwise', async () => {
    const sendMessage = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('chrome', {
      runtime: { sendMessage },
      storage: { onChanged: { addListener: vi.fn(), removeListener: vi.fn() } },
    });

    const unpinned = SkillSchema.parse({
      id: 's0',
      slug: 'unpinned',
      name: 'Unpinned',
      description: 'Not pinned to New Tab page so it should stay hidden there.',
      instructions: 'Do nothing.',
      surfaces: { ntp: false },
    });

    const root = createRoot(container);
    root.render(<PinnedSkills skills={[unpinned]} order={{ inline: [], ntp: [] }} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector('[data-testid="ntp-pinned-skills"]')).toBeNull();

    const eightPinned = Array.from({ length: 8 }, (_, i) =>
      SkillSchema.parse({
        id: `ntp-${i + 1}`,
        slug: `ntp-${i + 1}`,
        name: `NTP Skill ${i + 1}`,
        description: `Pinned skill ${i + 1} with long enough description to pass validation.`,
        instructions: `Run ${i + 1}.`,
        surfaces: { ntp: true },
      }),
    );

    root.render(<PinnedSkills skills={eightPinned} order={{ inline: [], ntp: ['ntp-2', 'ntp-1'] }} />);
    const row = await vi.waitFor(() => {
      const el = container.querySelector('[data-testid="ntp-pinned-skills"]');
      if (!el) throw new Error('waiting');
      return el;
    });
    const pills = row.querySelectorAll('.cc-ntp-pinned-pill');
    expect(pills).toHaveLength(6);
    expect(pills[0]?.textContent).toContain('NTP Skill 2');

    (pills[0] as HTMLButtonElement).click();
    expect(sendMessage).toHaveBeenCalledWith({
      type: MSG.SKILL_LAUNCH,
      payload: { skillId: 'ntp-2', ctx: { kind: 'page' } },
    });

    root.unmount();
  });
});
