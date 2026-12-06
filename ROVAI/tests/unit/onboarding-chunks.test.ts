// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DIST_DIR = resolve(process.cwd(), 'dist');

describe('008 AC-04: Onboarding bundle contains no background modules', () => {
  it('onboarding scripts contain no background-only logger/router markers', () => {
    const htmlPath = resolve(DIST_DIR, 'src/onboarding/index.html');
    expect(existsSync(htmlPath)).toBe(true);
    const html = readFileSync(htmlPath, 'utf8');
    const scripts = [...html.matchAll(/src="\/?([^"]+\.js)"/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);

    for (const rel of scripts) {
      const js = readFileSync(resolve(DIST_DIR, rel), 'utf8');
      expect(js).not.toContain('ipc-router');
      expect(js).not.toContain("createScopedLogger('router')");
    }
  });
});
