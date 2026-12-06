import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { ConversationProvider } from '../../src/sidecar/state/store';
import { MessageInput } from '../../src/sidecar/components/MessageInput';
import { SkillSchema, type Skill } from '../../src/shared/skills/schema';

function makeSiteSkill(slug: string, name: string, matches: string[]): Skill {
  return SkillSchema.parse({
    id: `id-${slug}`,
    slug,
    name,
    description: `Site helper for ${slug} that works on matching URLs automatically.`,
    instructions: `Run ${slug} workflow on the current page.`,
    matches,
    suggest: true,
    enabled: true,
    invocation: 'both',
  });
}

function setInputValue(el: HTMLTextAreaElement, val: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  setter?.call(el, val);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('016 T-03 — SkillSuggestions strip, ⌥1 shortcut, and mute persistence', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const store: Record<string, unknown> = {};
    (globalThis as unknown as { chrome: unknown }).chrome = {
      storage: {
        local: {
          get: vi.fn(async (k: string) => ({ [k]: store[k] })),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            Object.assign(store, obj);
          }),
        },
        onChanged: {
          addListener: vi.fn(),
          removeListener: vi.fn(),
        },
      },
      tabs: {
        query: vi.fn(async () => []),
        onActivated: { addListener: vi.fn(), removeListener: vi.fn() },
        onUpdated: { addListener: vi.fn(), removeListener: vi.fn() },
      },
      runtime: {
        sendMessage: vi.fn(async () => ({})),
        onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    };
  });

  afterEach(() => {
    container.remove();
  });

  it('caps at 2 site suggestions, fires Alt+1 shortcut, and hides immediately on mute', async () => {
    const onSend = vi.fn();
    const skills = [
      makeSiteSkill('jira-1', 'Triage Jira', ['https://acme.atlassian.net/*']),
      makeSiteSkill('jira-2', 'Draft Update', ['https://acme.atlassian.net/*']),
      makeSiteSkill('jira-3', 'Extra Three', ['https://acme.atlassian.net/*']),
      makeSiteSkill('gh-only', 'PR Review', ['*://github.com/*']),
    ];

    const root = createRoot(container);
    root.render(
      <ConversationProvider>
        <MessageInput
          onSend={onSend}
          skills={skills}
          isEmptyChat={true}
          tabUrl="https://acme.atlassian.net/browse/PLAT-1182"
        />
      </ConversationProvider>,
    );

    const strip = await vi.waitFor(() => {
      const el = container.querySelector('[data-testid="site-skill-suggestions"]');
      if (!el) throw new Error('waiting for suggestions');
      return el;
    });
    expect(strip.textContent).toContain('For acme.atlassian.net');
    expect(strip.querySelectorAll('.site-suggestion-row')).toHaveLength(2);
    expect(container.querySelector('[data-testid="site-suggestion-jira-3"]')).toBeNull();
    expect(container.querySelector('[data-testid="site-suggestion-gh-only"]')).toBeNull();

    // Flush passive useEffect so window keydown listener is attached, then trigger Alt+1
    await vi.waitFor(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: '1', code: 'Digit1', altKey: true, bubbles: true }),
      );
      expect(onSend).toHaveBeenCalledWith('', { skillId: 'id-jira-1' });
    });

    // Hides once text is typed, returns when cleared
    const textarea = container.querySelector<HTMLTextAreaElement>('textarea')!;
    setInputValue(textarea, 'hello');
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="site-skill-suggestions"]')).toBeNull();
    });
    setInputValue(textarea, '');
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="site-skill-suggestions"]')).not.toBeNull();
    });

    // Hides immediately on mute and stays hidden on same-origin navigation
    container.querySelector<HTMLButtonElement>('[data-testid="site-suggestions-mute"]')!.click();
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="site-skill-suggestions"]')).toBeNull();
    });

    root.render(
      <ConversationProvider>
        <MessageInput
          onSend={onSend}
          skills={skills}
          isEmptyChat={true}
          tabUrl="https://acme.atlassian.net/browse/PLAT-9999"
        />
      </ConversationProvider>,
    );
    await new Promise((r) => setTimeout(r, 30));
    expect(container.querySelector('[data-testid="site-skill-suggestions"]')).toBeNull();

    // Hides when chat is non-empty even on another unmuted host
    root.render(
      <ConversationProvider>
        <MessageInput
          onSend={onSend}
          skills={skills}
          isEmptyChat={false}
          tabUrl="https://github.com/org/repo/pull/1"
        />
      </ConversationProvider>,
    );
    await new Promise((r) => setTimeout(r, 30));
    expect(container.querySelector('[data-testid="site-skill-suggestions"]')).toBeNull();

    root.unmount();
  });
});
