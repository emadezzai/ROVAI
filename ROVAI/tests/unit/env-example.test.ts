// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROVAI_ROOT = process.cwd();

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|mjs|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const RUNTIME_NODE_VARS = new Set(['NODE_ENV', 'CI']);

describe('012 AC-03: All env vars documented in .env.example', () => {
  it('every referenced env var in src/scripts/tests appears in ROVAI/.env.example', () => {
    const envExample = readFileSync(resolve(ROVAI_ROOT, '.env.example'), 'utf8');
    const defined = new Set(
      envExample
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#') && l.includes('='))
        .map((l) => l.split('=')[0].trim()),
    );

    const missing: string[] = [];
    for (const dir of ['src', 'scripts', 'tests']) {
      for (const file of walk(resolve(ROVAI_ROOT, dir))) {
        const content = readFileSync(file, 'utf8');
        for (const m of content.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
          const name = m[1];
          if (!RUNTIME_NODE_VARS.has(name) && !defined.has(name)) {
            missing.push(`${name} (${file})`);
          }
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
