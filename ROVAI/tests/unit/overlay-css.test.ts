import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const repoRoot = process.cwd();
const overlayCssPath = resolve(repoRoot, 'src/overlay/styles/overlay.css');

describe('8.T1 — File test: CSS properties', () => {
  it('verifies src/overlay/styles/overlay.css exists and is non-empty', () => {
    expect(existsSync(overlayCssPath)).toBe(true);
    const content = readFileSync(overlayCssPath, 'utf8');
    expect(content.length).toBeGreaterThan(0);
  });

  it('verifies presence of @property --a definition', () => {
    const content = readFileSync(overlayCssPath, 'utf8');
    expect(content).toContain('@property --a');
    expect(content).toMatch(/syntax:\s*['"]<angle>['"]/);
    expect(content).toMatch(/initial-value:\s*0deg/);
    expect(content).toMatch(/inherits:\s*false/);
  });

  it('verifies animation: a 1250ms linear infinite', () => {
    const content = readFileSync(overlayCssPath, 'utf8');
    expect(content).toMatch(/animation:\s*a\s+1250ms\s+linear\s+infinite/);
  });

  it('verifies conic-gradient definition in root tokens', () => {
    const content = readFileSync(overlayCssPath, 'utf8');
    expect(content).toContain('--overlay-gradient');
    expect(content).toContain('conic-gradient');
    expect(content).toContain('#20808d');
    expect(content).toContain('#34d399');
    expect(content).toContain('#a78bfa');
    expect(content).toContain('#f472b6');
  });

  it('verifies #cc-overlay-border styles and blur filter', () => {
    const content = readFileSync(overlayCssPath, 'utf8');
    expect(content).toContain('#cc-overlay-border');
    expect(content).toContain('filter: blur(24px)');
    expect(content).toContain('border-image: var(--overlay-gradient) 1');
    expect(content).toContain('#cc-overlay-border.active');
  });

  it('verifies #cc-overlay-stop-button styles and pointer-events', () => {
    const content = readFileSync(overlayCssPath, 'utf8');
    expect(content).toContain('#cc-overlay-stop-button');
    expect(content).toMatch(/pointer-events:\s*auto/);
    expect(content).toMatch(/border-radius:\s*9999px/);
  });

  it('verifies #cc-status-pill styles and ripple animation', () => {
    const content = readFileSync(overlayCssPath, 'utf8');
    expect(content).toContain('#cc-status-pill');
    expect(content).toContain('.cc-ripple');
    expect(content).toContain('@keyframes cc-ripple');
    expect(content).toContain('.cc-pulse');
  });
});
