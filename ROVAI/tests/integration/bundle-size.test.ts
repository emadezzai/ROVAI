import { test, expect } from '@playwright/test';
import { readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

function getDirSize(dir: string): number {
  let size = 0;
  for (const item of readdirSync(dir)) {
    const full = join(dir, item);
    try {
      const s = statSync(full);
      size += s.isDirectory() ? getDirSize(full) : s.size;
    } catch {
      // ignore
    }
  }
  return size;
}

test('23.T2: bundle size verification — total bundle remains within production limits', async () => {
  const distDir = resolve(process.cwd(), 'dist');
  expect(existsSync(distDir)).toBe(true);

  const totalBytes = getDirSize(distDir);
  const totalMB = totalBytes / (1024 * 1024);

  // Assert total bundle size is under 15MB (generous upper bound)
  expect(totalMB).toBeLessThan(15);
  expect(totalBytes).toBeGreaterThan(10_000);
});
