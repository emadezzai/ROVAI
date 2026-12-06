import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';

test('23.T7: ESLint linter passes with 0 errors', async () => {
  const output = execSync('npm run lint', { cwd: process.cwd(), encoding: 'utf8' });
  expect(output).toContain('0 errors');
});
