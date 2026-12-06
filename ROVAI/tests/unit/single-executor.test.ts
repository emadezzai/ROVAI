// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('010 AC-05: Single executor & single agent loop', () => {
  it('no executeAgentTool and no turnsWithToolCalls remain in ROVAI/src', () => {
    const srcDir = resolve(process.cwd(), 'src');
    const hits: string[] = [];
    for (const file of walk(srcDir)) {
      const text = readFileSync(file, 'utf8');
      if (text.includes('executeAgentTool')) hits.push(`executeAgentTool: ${file}`);
      if (text.includes('turnsWithToolCalls')) hits.push(`turnsWithToolCalls: ${file}`);
    }
    expect(hits).toEqual([]);
  });
});
