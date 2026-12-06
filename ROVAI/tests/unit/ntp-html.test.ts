import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

describe('13.T1 — NTP HTML Template Verification', () => {
  const htmlPath = resolve(__dirname, '../../src/ntp/index.html');

  it('file exists in src/ntp/index.html', () => {
    expect(existsSync(htmlPath)).toBe(true);
  });

  it('contains root element for React mounting', () => {
    const content = readFileSync(htmlPath, 'utf-8');
    expect(content).toContain('id="root"');
  });

  it('includes link to stylesheet and module script tag', () => {
    const content = readFileSync(htmlPath, 'utf-8');
    expect(content).toContain('rel="stylesheet"');
    expect(content).toContain('type="module"');
    expect(content).toContain('src="./main.tsx"');
  });

  it('contains valid page title', () => {
    const content = readFileSync(htmlPath, 'utf-8');
    expect(content).toContain('<title>New Tab</title>');
  });
});
