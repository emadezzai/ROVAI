// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REPO_ROOT = resolve(process.cwd(), '..');

describe('012 AC-01 & AC-04: CI workflow and Dependabot config', () => {
  it('ci.yml runs typecheck -> lint -> build -> test:unit on node 20 with contents: read', () => {
    const ci = readFileSync(resolve(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8');
    expect(ci).toContain('contents: read');
    expect(ci).toContain('node-version: 20');
    expect(ci).toContain('working-directory: ROVAI');

    const tcIdx = ci.indexOf('npm run typecheck');
    const lintIdx = ci.indexOf('npm run lint');
    const buildIdx = ci.indexOf('npm run build');
    const unitIdx = ci.indexOf('npm run test:unit');
    expect(tcIdx).toBeGreaterThan(-1);
    expect(lintIdx).toBeGreaterThan(tcIdx);
    expect(buildIdx).toBeGreaterThan(lintIdx);
    expect(unitIdx).toBeGreaterThan(buildIdx);
    expect(ci).toContain('python3 tools/security_gate.py');
  });

  it('dependabot.yml configures weekly grouped npm updates in /ROVAI', () => {
    const dep = readFileSync(resolve(REPO_ROOT, '.github/dependabot.yml'), 'utf8');
    expect(dep).toContain('version: 2');
    expect(dep).toContain('package-ecosystem: npm');
    expect(dep).toContain('directory: /ROVAI');
    expect(dep).toContain('interval: weekly');
    expect(dep).toContain('package-ecosystem: github-actions');
  });
});
