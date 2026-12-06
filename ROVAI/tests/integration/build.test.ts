import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('23.T1: build output generates complete dist directory with manifest.json', async () => {
  const root = process.cwd();
  const distDir = resolve(root, 'dist');
  const manifestPath = resolve(distDir, 'manifest.json');

  expect(existsSync(distDir)).toBe(true);
  expect(existsSync(manifestPath)).toBe(true);

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  expect(manifest.manifest_version).toBe(3);
  expect(manifest.name).toContain('ROVAI');
  expect(manifest.version).toBeDefined();
});
