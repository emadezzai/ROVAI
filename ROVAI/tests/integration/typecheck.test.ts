import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';

test('23.T6: TypeScript static typechecker reports 0 errors', async () => {
  const output = execSync('npm run typecheck', { cwd: process.cwd(), encoding: 'utf8' });
  expect(output).toContain('typecheck');
});
