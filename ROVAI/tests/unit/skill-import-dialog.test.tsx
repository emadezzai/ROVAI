// @vitest-environment jsdom
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ImportDialog } from '../../src/options/sections/skills/ImportDialog';
import { ReviewDialog } from '../../src/options/sections/skills/ReviewDialog';
import { UpdateCard } from '../../src/options/sections/skills/UpdateCard';
import { PendingReviewList } from '../../src/options/sections/skills/PendingReviewList';
import { SkillSchema } from '../../src/shared/skills/schema';
import type { SkillPackage } from '../../src/shared/skills/package';
import type { PendingUpdate } from '../../src/shared/skills/fetch-package';
import type { PendingReviewEntry } from '../../src/shared/skills/install';

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function makePkg(overrides: Partial<SkillPackage['skill']> = {}): SkillPackage {
  return {
    skill: SkillSchema.parse({
      id: 'pkg-1',
      slug: 'brand-copy-review',
      name: 'Brand Copy Review',
      description: 'Reviews marketing headlines using banned terms reference list.',
      instructions: 'Read references/banned-terms.csv and review copy.',
      invocation: 'both',
      kind: 'tools',
      allowedTools: ['browser_read', 'browser_click'],
      requires: {
        mcp: [{ serverId: 'slack', catalogId: 'slack', tools: [{ name: 'post_message', class: 'write' }], optional: false }],
      },
      ...overrides,
    }),
    files: [
      {
        path: 'references/banned-terms.csv',
        bytes: new TextEncoder().encode('cheap,freebie\n'),
        mime: 'text/csv',
      },
    ],
    source: {
      kind: 'url',
      url: 'https://example.com/brand-copy-review.zip',
      importedAt: 1_700_000_000_000,
    },
  };
}

describe('021 UI components — ImportDialog, ReviewDialog, UpdateCard, PendingReviewList', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    root.unmount();
    host.remove();
  });

  it('ImportDialog renders org policy lock banner when importDisabled is true', async () => {
    root.render(
      <ImportDialog
        open
        importDisabled
        onParsed={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await vi.waitFor(() => {
      const locked = host.querySelector('[data-testid="skill-import-locked"]');
      expect(locked?.textContent).toContain('disabled');
      expect(host.querySelector('[data-testid="skill-import-url-input"]')).toBeNull();
    });
  });

  it('ImportDialog Paste SKILL.md parses frontmatter and passes packages to onParsed', async () => {
    const onParsed = vi.fn();
    root.render(
      <ImportDialog
        open
        importDisabled={false}
        onParsed={onParsed}
        onClose={vi.fn()}
      />,
    );

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="skill-import-tab-paste"]')).toBeTruthy();
    });

    (host.querySelector('[data-testid="skill-import-tab-paste"]') as HTMLButtonElement).click();

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="skill-import-paste-input"]')).toBeTruthy();
    });

    const ta = host.querySelector('[data-testid="skill-import-paste-input"]') as HTMLTextAreaElement;
    setNativeValue(
      ta,
      `---
name: Pasted Reviewer
slug: pasted-reviewer
description: Reviews pasted product descriptions for clarity and tone requirements.
---
Check every bullet point carefully.`,
    );

    await vi.waitFor(() => {
      const btn = host.querySelector('[data-testid="skill-import-paste-submit"]') as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
    (host.querySelector('[data-testid="skill-import-paste-submit"]') as HTMLButtonElement).click();

    await vi.waitFor(() => {
      expect(onParsed).toHaveBeenCalledTimes(1);
      expect(onParsed.mock.calls[0][0][0].skill.slug).toBe('pasted-reviewer');
    });
  });

  it('ReviewDialog displays capabilities, diff lines, slug clash radio choices, and calls onInstall', async () => {
    const pkg = makePkg();
    const clash = SkillSchema.parse({
      id: 'existing-1',
      slug: 'brand-copy-review',
      name: 'Brand Copy Review (Existing)',
      description: 'Already installed brand copy skill with matching slug name.',
      instructions: 'Old instructions.',
    });
    const onInstall = vi.fn();

    root.render(
      <ReviewDialog
        open
        pkg={pkg}
        clash={clash}
        diff={[
          { kind: 'del', text: 'Old instructions.' },
          { kind: 'add', text: 'Read references/banned-terms.csv and review copy.' },
        ]}
        onInstall={onInstall}
        onClose={vi.fn()}
      />,
    );

    await vi.waitFor(() => {
      const capsEl = host.querySelector('[data-testid="skill-review-caps"]');
      expect(capsEl?.textContent?.toLowerCase()).toContain('slack');
      expect(host.querySelector('[data-testid="skill-review-diff"]')?.textContent).toContain('+ Read references/banned-terms.csv');
      expect(host.querySelector('[data-testid="skill-review-clash"]')?.textContent).toContain('brand-copy-review-2');
    });

    (host.querySelector('[data-testid="skill-clash-replace"]') as HTMLInputElement).click();
    (host.querySelector('[data-testid="skill-review-install-btn"]') as HTMLButtonElement).click();

    await vi.waitFor(() => {
      expect(onInstall).toHaveBeenCalledTimes(1);
      expect(onInstall.mock.calls[0][0].as).toBe('replace');
      expect(onInstall.mock.calls[0][0].reviewed.length).toBeGreaterThan(0);
    });
  });

  it('UpdateCard and PendingReviewList trigger review and dismiss callbacks', async () => {
    const pkg = makePkg();
    const updates: PendingUpdate[] = [
      {
        existing: pkg.skill,
        nextPackage: pkg,
        diff: [{ kind: 'add', text: 'New step' }],
        newCapabilities: [{ id: 'mcp:sheets', kind: 'mcp', sentence: 'Connects to MCP server: sheets', risky: true }],
      },
    ];
    const pending: PendingReviewEntry[] = [
      {
        id: 'pending-1',
        slug: 'team-helper',
        name: 'Team Helper',
        skill: pkg.skill,
        filePaths: ['references/a.md'],
        receivedAt: Date.now(),
      },
    ];
    const onReviewUpdate = vi.fn();
    const onReviewPending = vi.fn();

    root.render(
      <div>
        <UpdateCard updates={updates} onReviewUpdate={onReviewUpdate} onDismiss={vi.fn()} />
        <PendingReviewList entries={pending} onReview={onReviewPending} onDismiss={vi.fn()} />
      </div>,
    );

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="skill-updates-card"]')?.textContent).toContain('+1 new capability');
      expect(host.querySelector('[data-testid="pending-skill-team-helper"]')?.textContent).toContain('1 files');
    });

    (host.querySelector('[data-testid="skill-review-update-brand-copy-review"]') as HTMLButtonElement).click();
    (host.querySelector('[data-testid="pending-review-btn-team-helper"]') as HTMLButtonElement).click();

    expect(onReviewUpdate).toHaveBeenCalledWith(updates[0]);
    expect(onReviewPending).toHaveBeenCalledWith(pending[0]);
  });
});
