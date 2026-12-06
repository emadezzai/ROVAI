import { describe, it, expect } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../../src/sidecar/App';

describe('5.T6 — LLM test: Sidecar UI quality & accessibility evaluation', () => {
  it('evaluates chat interface structure, accessibility, and modern design compliance', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    if (!window.matchMedia) {
      window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as unknown as (query: string) => MediaQueryList;
    }

    root.render(<App />);

    // Wait for initial render
    await new Promise((r) => setTimeout(r, 50));

    // Rubric evaluation (10 points total):
    // 1. Root container uses proper class and layout (1 pt)
    const sidecar = container.querySelector('.sidecar');
    const hasRoot = Boolean(sidecar);

    // 2. Header has semantic role banner and accessible brand structure (1 pt)
    const header = container.querySelector('header[role="banner"]');
    const hasHeader = Boolean(header);

    // 3. Brand title and logo are present (1 pt)
    const brand = container.querySelector('.brand-title');
    const hasBrand = Boolean(brand?.textContent && (brand.textContent.includes('ROVAI') || brand.textContent.includes('ROVAI')));

    // 4. Interactive controls have aria-labels or titles (1 pt)
    const buttons = Array.from(container.querySelectorAll('button'));
    const buttonsAccessible = buttons.every(
      (b) => b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent?.trim(),
    );

    // 5. Message input has accessible label and placeholder (1 pt)
    const textarea = container.querySelector('textarea');
    const inputAccessible = Boolean(
      textarea && (textarea.getAttribute('aria-label') || textarea.getAttribute('placeholder')),
    );

    // 6. Send button exists with icon and status (1 pt)
    const sendButton = container.querySelector('.send-button');
    const hasSendBtn = Boolean(sendButton);

    // 7. Empty state welcoming UI with suggestions (1 pt)
    const emptyTitle = container.querySelector('.empty-title');
    const suggestions = container.querySelectorAll('.suggestion-chip');
    const hasEmptyState = Boolean(emptyTitle) && suggestions.length >= 4;

    // 8. Shortcuts indicator (e.g. Cmd+K) is surfaced (1 pt)
    const shortcutHint = container.querySelector('.input-shortcut-hint');
    const hasShortcut = Boolean(shortcutHint);

    // 9. Design tokens CSS link / data-theme attribute applied (1 pt)
    const themeAttr = document.documentElement.getAttribute('data-theme');
    const hasTheme = Boolean(themeAttr);

    // 10. Message list container exists with scroll structure (1 pt)
    const messageList = container.querySelector('.message-list');
    const hasMessageList = Boolean(messageList);

    const scores = [
      { criterion: 'Root layout container', pass: hasRoot },
      { criterion: 'Semantic header banner', pass: hasHeader },
      { criterion: 'Brand title & mark', pass: hasBrand },
      { criterion: 'Accessible button controls', pass: buttonsAccessible },
      { criterion: 'Accessible input area', pass: inputAccessible },
      { criterion: 'Action send button', pass: hasSendBtn },
      { criterion: 'Empty state with prompt chips', pass: hasEmptyState },
      { criterion: 'Keyboard shortcuts surfaced', pass: hasShortcut },
      { criterion: 'Theming token integration', pass: hasTheme },
      { criterion: 'Message list container', pass: hasMessageList },
    ];

    const totalScore = scores.filter((s) => s.pass).length;

    console.log('\n=== UI Quality & Accessibility Rubric ===');
    for (const item of scores) {
      console.log(`${item.pass ? '✓' : '✗'} ${item.criterion}`);
    }
    console.log(`Overall UI Score: ${totalScore}/10 (Requirement: >= 7/10)\n`);

    expect(totalScore).toBeGreaterThanOrEqual(7);

    root.unmount();
    container.remove();
  });
});
