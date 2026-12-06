import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('22.T3 — Test: fixtures load', () => {
  it('reads basic.html and verifies expected interactive DOM elements', () => {
    const basicPath = resolve(__dirname, '../fixtures/pages/basic.html');
    expect(existsSync(basicPath)).toBe(true);

    const content = readFileSync(basicPath, 'utf8');
    expect(content).toContain('<h1>Test Content Heading</h1>');
    expect(content).toContain('id="test-button"');
    expect(content).toContain('id="test-input"');
    expect(content).toContain('id="test-select"');
  });

  it('reads form.html, ecommerce.html, and slow.html fixtures', () => {
    const pagesDir = resolve(__dirname, '../fixtures/pages');
    const formHtml = readFileSync(resolve(pagesDir, 'form.html'), 'utf8');
    const ecomHtml = readFileSync(resolve(pagesDir, 'ecommerce.html'), 'utf8');
    const slowHtml = readFileSync(resolve(pagesDir, 'slow.html'), 'utf8');

    expect(formHtml).toContain('id="contact-form"');
    expect(ecomHtml).toContain('Autonomous Drone Pro X');
    expect(slowHtml).toContain('id="delayed-container"');
  });
});
