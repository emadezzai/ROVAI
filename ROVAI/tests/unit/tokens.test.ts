import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

describe('5.T1 — File test: tokens.css', () => {
  const tokensPath = resolve(process.cwd(), 'src/sidecar/styles/tokens.css');

  it('tokens.css exists in the filesystem', () => {
    expect(existsSync(tokensPath)).toBe(true);
  });

  it('defines all required design tokens and CSS variables in :root', () => {
    const css = readFileSync(tokensPath, 'utf8');

    // Color tokens
    expect(css).toContain('--bg-primary:');
    expect(css).toContain('--bg-secondary:');
    expect(css).toContain('--bg-tertiary:');
    expect(css).toContain('--fg-primary:');
    expect(css).toContain('--fg-secondary:');
    expect(css).toContain('--fg-tertiary:');
    expect(css).toContain('--border:');
    expect(css).toContain('--accent:');
    expect(css).toContain('--accent-hover:');
    expect(css).toContain('--accent-light:');
    expect(css).toContain('--error:');
    expect(css).toContain('--success:');
    expect(css).toContain('--warning:');
    expect(css).toContain('--user-bubble:');
    expect(css).toContain('--assistant-bubble:');

    // Typography & shape tokens
    expect(css).toContain('--font-sans:');
    expect(css).toContain('--font-mono:');
    expect(css).toContain('--radius-sm:');
    expect(css).toContain('--radius-md:');
    expect(css).toContain('--radius-lg:');
    expect(css).toContain('--shadow-sm:');
    expect(css).toContain('--shadow-md:');
    expect(css).toContain('--shadow-lg:');
  });

  it('defines dark theme overrides under [data-theme="dark"]', () => {
    const css = readFileSync(tokensPath, 'utf8');

    expect(css).toContain('[data-theme="dark"]');
    const darkSection = css.split('[data-theme="dark"]')[1];
    expect(darkSection).toBeDefined();
    expect(darkSection).toContain('--bg-primary:');
    expect(darkSection).toContain('--bg-secondary:');
    expect(darkSection).toContain('--fg-primary:');
    expect(darkSection).toContain('--border:');
  });
});
