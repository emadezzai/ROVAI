// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

function nonBlankNonCommentLines(filePath: string): number {
  const lines = readFileSync(filePath, 'utf8').split('\n');
  let count = 0;
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith('//')) continue;
    count++;
  }
  return count;
}

describe('011 AC-02: Split god files size caps', () => {
  it('handlers/chat/*.ts and sidecar/App.tsx are <= 500 non-blank non-comment lines', () => {
    const root = process.cwd();
    const chatDir = resolve(root, 'src/background/handlers/chat');
    for (const f of readdirSync(chatDir)) {
      if (!f.endsWith('.ts')) continue;
      const n = nonBlankNonCommentLines(join(chatDir, f));
      expect(n, `${f} has ${n} lines`).toBeLessThanOrEqual(500);
    }

    const indexLines = nonBlankNonCommentLines(join(chatDir, 'index.ts'));
    expect(indexLines, `index.ts has ${indexLines} lines`).toBeLessThanOrEqual(60);

    const appLines = nonBlankNonCommentLines(resolve(root, 'src/sidecar/App.tsx'));
    expect(appLines, `sidecar/App.tsx has ${appLines} lines`).toBeLessThanOrEqual(500);
  });
});
