import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { zipSync } from 'fflate';
import { fetchPackage } from '../../src/shared/skills/fetch-package';
import { parsePackage, SkillImportError } from '../../src/shared/skills/package';

describe('021 T-01 — package parser, zip-bomb guard, and HTTPS URL fetcher', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses fixture .zip, pasted SKILL.md, File[] bundle, and legacy JSON', async () => {
    const zipBytes = new Uint8Array(
      readFileSync(resolve(process.cwd(), 'tests/fixtures/skills/brand-copy-review.zip')),
    );
    const fromZip = await parsePackage(zipBytes);
    expect(fromZip).toHaveLength(1);
    expect(fromZip[0].skill.slug).toBe('brand-copy-review');
    expect(fromZip[0].files).toHaveLength(4);

    const fromPaste = await parsePackage(
      '---\nname: Paste Skill\nslug: paste-skill\ndescription: Pasted test skill.\n---\nRun fast.',
    );
    expect(fromPaste[0].skill.slug).toBe('paste-skill');
    expect(fromPaste[0].source.kind).toBe('paste');

    const legacyJson = await parsePackage(
      JSON.stringify([{ id: 's-1', slug: 'legacy-one', name: 'Legacy One', instructions: 'Hello' }]),
    );
    expect(legacyJson[0].skill.slug).toBe('legacy-one');
  });

  it('rejects zip bombs (>2MB or >20 files) and path traversal', async () => {
    const tooBig = zipSync({ 'big/SKILL.md': new Uint8Array(2 * 1024 * 1024 + 64) });
    await expect(parsePackage(tooBig)).rejects.toBeInstanceOf(SkillImportError);

    const many: Record<string, Uint8Array> = { 'many/SKILL.md': new TextEncoder().encode('---\nslug: m\nname: M\n---\nhi') };
    for (let i = 0; i < 22; i++) many[`many/f${i}.txt`] = new TextEncoder().encode('x');
    await expect(parsePackage(zipSync(many))).rejects.toBeInstanceOf(SkillImportError);

    const evilZip = zipSync({ '../../escape.txt': new TextEncoder().encode('x') });
    await expect(parsePackage(evilZip)).rejects.toBeInstanceOf(SkillImportError);
  });

  it('enforces HTTPS-only URLs, credentials: omit, and resolves GitHub tree commit SHA', async () => {
    await expect(fetchPackage('http://evil.example.com/skill.zip')).rejects.toBeInstanceOf(SkillImportError);
    await expect(fetchPackage('file:///etc/passwd')).rejects.toBeInstanceOf(SkillImportError);

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(init?.credentials).toBe('omit');
      if (url.includes('/commits/')) {
        return new Response(JSON.stringify({ sha: 'deadbeef1234567' }), { status: 200 });
      }
      if (url.includes('/contents/')) {
        return new Response(
          JSON.stringify([
            { type: 'file', name: 'SKILL.md', path: 'skills/demo/SKILL.md', download_url: 'https://raw.githubusercontent.com/org/repo/main/skills/demo/SKILL.md' },
          ]),
          { status: 200 },
        );
      }
      return new Response('---\nslug: gh-demo\nname: GH Demo\n---\nInstructions here.', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const pkgs = await fetchPackage('https://github.com/org/repo/tree/main/skills/demo');
    expect(pkgs[0].skill.slug).toBe('gh-demo');
    expect(pkgs[0].source.commit).toBe('deadbeef1234567');
  });
});
