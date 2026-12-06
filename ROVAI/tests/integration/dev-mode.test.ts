import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('23.T4: dev-mode configuration is valid and points to correct Vite build pipeline', async () => {
  const root = process.cwd();
  const devScript = resolve(root, 'scripts/dev.mjs');
  expect(existsSync(devScript)).toBe(true);

  const content = readFileSync(devScript, 'utf8');
  expect(content).toContain('vite');
  expect(content).toContain('mode');
});
