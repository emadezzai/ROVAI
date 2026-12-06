import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

test('23.T3: package-zip script generates valid distribution ZIP archive', async () => {
  const root = process.cwd();
  execSync('node scripts/package-zip.mjs', { cwd: root, stdio: 'pipe' });

  const zipPath = resolve(root, 'releases/rovai.zip');
  expect(existsSync(zipPath)).toBe(true);

  const stats = statSync(zipPath);
  expect(stats.size).toBeGreaterThan(1000);
});
