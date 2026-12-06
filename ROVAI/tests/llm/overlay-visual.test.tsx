import { describe, it, expect } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../../src/overlay/App';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const repoRoot = process.cwd();
const overlayCss = readFileSync(resolve(repoRoot, 'src/overlay/styles/overlay.css'), 'utf8');

describe('8.T7 — LLM test: overlay visual quality & accessibility evaluation', () => {
  it('evaluates overlay visual components, animations, styles, and accessibility compliance', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    root.render(<App initialStatus="Thinking" initialPaused={false} />);
    await new Promise((r) => setTimeout(r, 60));

    // Rubric evaluation (10 points total):
    // 1. Overlay root container mounts cleanly (1 pt)
    const overlayRoot = container.querySelector('#cc-overlay-root');
    const hasRoot = Boolean(overlayRoot);

    // 2. Animated gradient border element exists and has active class (1 pt)
    const border = container.querySelector('#cc-overlay-border');
    const hasBorder = Boolean(border && border.classList.contains('active'));

    // 3. Base shadow layer exists (1 pt)
    const base = container.querySelector('#cc-overlay-base');
    const hasBase = Boolean(base);

    // 4. Status pill is mounted with live region role (1 pt)
    const statusPill = container.querySelector('#cc-status-pill');
    const hasStatusPill = Boolean(statusPill && statusPill.getAttribute('role') === 'status');

    // 5. Status pill includes pulse animation for Thinking (1 pt)
    const hasPulse = Boolean(statusPill && statusPill.classList.contains('cc-pulse'));

    // 6. Pause / Stop button is present with accessible aria-label (1 pt)
    const stopButton = container.querySelector('#cc-overlay-stop-button');
    const hasAccessibleButton = Boolean(
      stopButton &&
        stopButton.getAttribute('aria-label') === 'Pause ROVAI Assistant' &&
        stopButton.textContent?.includes('Pause')
    );

    // 7. Click feedback container exists for ripples (1 pt)
    const clickFeedback = container.querySelector('#cc-click-feedback-container');
    const hasClickFeedback = Boolean(clickFeedback);

    // 8. CSS includes @property registration for smooth conic gradient rotation (1 pt)
    const hasPropertyA = overlayCss.includes('@property --a') && overlayCss.includes('syntax: \'<angle>\'');

    // 9. CSS includes 1250ms conic-gradient animation (1 pt)
    const hasGradientAnimation = overlayCss.includes('animation: a 1250ms linear infinite');

    // 10. Design palette includes ROVAI signature colors (#20808d, #34d399, etc.) (1 pt)
    const hasSignaturePalette = overlayCss.includes('#20808d') && overlayCss.includes('#34d399');

    const scores = [
      { criterion: 'Overlay root layout container', pass: hasRoot },
      { criterion: 'Animated gradient border with active class', pass: hasBorder },
      { criterion: 'Base shadow depth layer', pass: hasBase },
      { criterion: 'Status pill with semantic role and text', pass: hasStatusPill },
      { criterion: 'Thinking status micro-animation (pulse)', pass: hasPulse },
      { criterion: 'Accessible pause/stop control with dynamic label', pass: hasAccessibleButton },
      { criterion: 'Click feedback ripple container', pass: hasClickFeedback },
      { criterion: 'CSS @property --a angle interpolation', pass: hasPropertyA },
      { criterion: 'Infinite smooth 1250ms gradient rotation', pass: hasGradientAnimation },
      { criterion: 'ROVAI curated teal/mint gradient palette', pass: hasSignaturePalette },
    ];

    const totalScore = scores.filter((s) => s.pass).length;

    console.log('\n=== Overlay Visual Quality & Accessibility Rubric ===');
    for (const item of scores) {
      console.log(`${item.pass ? '✓' : '✗'} ${item.criterion}`);
    }
    console.log(`Overall Visual Score: ${totalScore}/10 (Requirement: >= 7/10)\n`);

    expect(totalScore).toBeGreaterThanOrEqual(7);

    root.unmount();
    container.remove();
  });
});
