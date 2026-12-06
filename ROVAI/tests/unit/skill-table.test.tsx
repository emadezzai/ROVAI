// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { SkillTable } from '../../src/sidecar/components/SkillTable';
import { SkillSchema } from '../../src/shared/skills/schema';

describe('020 T-03 — SkillTable missing cells, 50-row window, mismatch banner, and chaining menu', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('AC-02 & AC-05: highlights missing cells, windows >50 rows, disables mismatched chain targets, and renders mismatch alert', async () => {
    const onChainSkill = vi.fn();
    const rows = Array.from({ length: 55 }, (_, i) => ({
      title: i === 0 ? '' : `Product ${i}`,
      price: i * 10,
    }));
    const skills = [
      SkillSchema.parse({
        id: 'sk-match',
        slug: 'mail-rows',
        name: 'Email Rows',
        instructions: 'Email {{rows}}',
        args: [{ name: 'rows', label: 'Rows', required: true }],
      }),
      SkillSchema.parse({
        id: 'sk-miss',
        slug: 'needs-other',
        name: 'Needs Other',
        instructions: 'Use {{other_var}}',
        args: [{ name: 'other_var', label: 'Other', required: true }],
      }),
    ];

    const root = createRoot(container);
    root.render(
      <SkillTable
        output={{
          format: 'table',
          columns: [
            { name: 'title', type: 'text', required: true },
            { name: 'price', type: 'number', required: true },
          ],
          rows,
          missing: [{ row: 0, col: 'title' }],
          missingCount: 1,
        }}
        skills={skills}
        onChainSkill={onChainSkill}
      />,
    );

    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-table-missing-count"]')?.textContent).toBe('1 missing');
    });
    expect(container.querySelector('[data-testid="skill-cell-missing-0-title"]')?.textContent).toBe('missing');
    expect(container.querySelectorAll('tbody tr')).toHaveLength(50);

    (container.querySelector('[data-testid="skill-table-show-all"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(container.querySelectorAll('tbody tr')).toHaveLength(55));

    (container.querySelector('[data-testid="skill-table-chain-btn"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(container.querySelector('[data-testid="skill-table-chain-menu"]')).toBeTruthy());

    const missBtn = container.querySelector('[data-testid="skill-chain-target-needs-other"]') as HTMLButtonElement;
    const matchBtn = container.querySelector('[data-testid="skill-chain-target-mail-rows"]') as HTMLButtonElement;
    expect(missBtn.disabled).toBe(true);
    expect(matchBtn.disabled).toBe(false);

    matchBtn.click();
    expect(onChainSkill).toHaveBeenCalledWith('sk-match', expect.any(String), 0);

    // Mismatch alert hides table and shows errors + Retry
    const onRetry = vi.fn();
    root.render(
      <SkillTable
        output={{
          format: 'table',
          columns: [],
          rows: [],
          mismatch: true,
          errors: ['price: expected number at row 1'],
        }}
        onRetry={onRetry}
      />,
    );
    await vi.waitFor(() => expect(container.querySelector('[data-testid="skill-table-mismatch"]')).toBeTruthy());
    expect(container.querySelector('[data-testid="skill-table"]')).toBeNull();
    (container.querySelector('[data-testid="skill-table-retry"]') as HTMLButtonElement).click();
    expect(onRetry).toHaveBeenCalledTimes(1);

    root.unmount();
  });
});
