// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC_ROOT = join(process.cwd(), 'src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const ALLOWED_FILES = new Set([
  'background/llm/api-key.ts',
  'background/llm/migrate-key.ts',
]);

describe('AC-05: Single API key reader', () => {
  it('only background/llm/* (plus 005-pending sidecar/lib) references llm.apiKey, keyManager, or settings.apiKey', () => {
    const violations: string[] = [];
    const pattern = /llm\.apiKey|keyManager|settings\.apiKey/;

    for (const file of walk(SRC_ROOT)) {
      const rel = relative(SRC_ROOT, file).replace(/\\/g, '/');
      if (ALLOWED_FILES.has(rel)) continue;
      const content = readFileSync(file, 'utf8');
      if (pattern.test(content)) {
        violations.push(rel);
      }
    }

    expect(violations).toEqual([]);
  });
});
