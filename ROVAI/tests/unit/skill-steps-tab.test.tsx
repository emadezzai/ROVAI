// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { SkillSteps } from '../../src/options/sections/skills/SkillSteps';
import type { SkillStep } from '../../src/shared/skills/schema';

describe('015 T-05 — Options SkillSteps builder tab', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('supports adding, keyboard reordering, validation error banner, record & test run', async () => {
    const initial: SkillStep[] = [
      { id: 's1', type: 'open', instruction: 'https://a.test', onFail: 'stop' },
      { id: 's2', type: 'act', instruction: 'Click Export', onFail: 'stop' },
    ];
    const onChange = vi.fn();
    const onRecord = vi.fn();
    const onTestRun = vi.fn();
    const root = createRoot(container);

    root.render(
      <SkillSteps
        steps={initial}
        error={'Unknown variable "{{foo}}" in step 2.'}
        onChange={onChange}
        onRecord={onRecord}
        onTestRun={onTestRun}
      />,
    );

    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-steps-error"]')?.textContent).toContain('{{foo}}');
    });

    const row0 = container.querySelector('[data-testid="skill-step-row-0"]') as HTMLDivElement;
    row0.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }));
    expect(onChange).toHaveBeenCalledWith([initial[1], initial[0]]);

    (container.querySelector('[data-testid="skill-steps-add-btn"]') as HTMLButtonElement).click();
    expect(onChange).toHaveBeenCalledWith(
      expect.arrayContaining([
        initial[0],
        initial[1],
        expect.objectContaining({ type: 'act', onFail: 'stop' }),
      ]),
    );

    (container.querySelector('[data-testid="skill-steps-record-btn"]') as HTMLButtonElement).click();
    expect(onRecord).toHaveBeenCalledTimes(1);

    (container.querySelector('[data-testid="skill-steps-test-btn"]') as HTMLButtonElement).click();
    expect(onTestRun).toHaveBeenCalledTimes(1);

    root.unmount();
  });
});
