// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DIST_DIR = resolve(process.cwd(), 'dist');

function referencedScripts(htmlPath: string): string[] {
  const html = readFileSync(htmlPath, 'utf8');
  const matches = [...html.matchAll(/src="\/?([^"]+\.js)"/g)];
  return matches.map((m) => m[1]);
}

describe('005 AC-05: UI bundles contain no api.minimax.io or x-api-key', () => {
  it('sidecar and options chunks are clean of direct API strings', () => {
    if (!existsSync(DIST_DIR)) {
      throw new Error('dist/ not found — run npm run build first');
    }
    const htmls = [
      resolve(DIST_DIR, 'src/sidecar/index.html'),
      resolve(DIST_DIR, 'src/options/options.html'),
    ];
    for (const html of htmls) {
      expect(existsSync(html)).toBe(true);
      for (const relJs of referencedScripts(html)) {
        const js = readFileSync(resolve(DIST_DIR, relJs), 'utf8');
        expect(js).not.toContain('api.minimax.io');
        expect(js).not.toContain('x-api-key');
      }
    }
  });
});
