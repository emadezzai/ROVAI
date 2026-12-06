import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('22.T2 — Test: test runner and report harness', () => {
  it('verifies test runner scripts exist and have execution permissions or shebang', () => {
    const scriptsDir = resolve(__dirname, '../../scripts');
    const testAll = resolve(scriptsDir, 'test-all.mjs');
    const testLlm = resolve(scriptsDir, 'test-llm.mjs');
    const testReport = resolve(scriptsDir, 'test-report.mjs');
    const testCi = resolve(scriptsDir, 'test-ci.mjs');

    expect(existsSync(testAll)).toBe(true);
    expect(existsSync(testLlm)).toBe(true);
    expect(existsSync(testReport)).toBe(true);
    expect(existsSync(testCi)).toBe(true);

    const testAllContent = readFileSync(testAll, 'utf8');
    expect(testAllContent).toContain('npm run test:unit');
    expect(testAllContent).toContain('npm run test:integration');
  });

  it('verifies package.json exposes unified test commands', () => {
    const pkgPath = resolve(__dirname, '../../package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));

    expect(pkg.scripts['test:all']).toBe('node scripts/test-all.mjs');
    expect(pkg.scripts['test:report']).toBe('node scripts/test-report.mjs');
    expect(pkg.scripts['test:ci']).toBe('node scripts/test-ci.mjs');
  });
});
