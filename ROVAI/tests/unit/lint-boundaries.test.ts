// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ESLint } = require('eslint') as {
  ESLint: new (opts: { cwd: string }) => {
    lintText: (
      code: string,
      opts: { filePath: string },
    ) => Promise<Array<{ messages: Array<{ ruleId: string | null }> }>>;
  };
};

describe('005/008 ESLint layer boundary rules', () => {
  const eslint = new ESLint({ cwd: process.cwd() });

  it('blocks @anthropic-ai/sdk and shared/llm/client in src/sidecar/', async () => {
    const results = await eslint.lintText(
      `import Anthropic from '@anthropic-ai/sdk';\nimport { createLLMClient } from '../shared/llm/client';\nexport { Anthropic, createLLMClient };\n`,
      { filePath: 'src/sidecar/x.ts' },
    );
    const ruleIds = results[0].messages.map((m) => m.ruleId);
    expect(ruleIds.filter((r) => r === 'no-restricted-imports').length).toBe(2);
  });

  it('blocks cross-layer imports across all 4 zones including type-only imports', async () => {
    const cases: Array<{ filePath: string; code: string }> = [
      { filePath: 'src/shared/x.ts', code: `import { state } from '../background/state';\nexport { state };\n` },
      { filePath: 'src/shared/y.ts', code: `import type { ChapterMarker } from '../content/transcript';\nexport type { ChapterMarker };\n` },
      { filePath: 'src/background/handlers/x.ts', code: `import { synthesize } from '../../voice/tts';\nexport { synthesize };\n` },
      { filePath: 'src/content/x.ts', code: `import { state } from '../background/state';\nexport { state };\n` },
      { filePath: 'src/onboarding/x.ts', code: `import { completeOnboarding } from '../background/onboarding/state';\nexport { completeOnboarding };\n` },
      { filePath: 'src/sidecar/y.ts', code: `import type { VideoStudyPayload } from '../content/transcript';\nexport type { VideoStudyPayload };\n` },
    ];

    for (const c of cases) {
      const res = await eslint.lintText(c.code, { filePath: c.filePath });
      const hits = res[0].messages.filter((m) => m.ruleId === 'no-restricted-imports');
      expect(hits.length, `expected no-restricted-imports for ${c.filePath}`).toBeGreaterThan(0);
    }
  });

  it('allows shared-subfolder and same-context imports', async () => {
    const allowed: Array<{ filePath: string; code: string }> = [
      { filePath: 'src/background/handlers/voice.ts', code: `import { synthesize } from '../../shared/voice/tts';\nexport { synthesize };\n` },
      { filePath: 'src/ntp/x.ts', code: `import { SearchBox } from './components/SearchBox';\nexport { SearchBox };\n` },
    ];

    for (const c of allowed) {
      const res = await eslint.lintText(c.code, { filePath: c.filePath });
      const hits = res[0].messages.filter((m) => m.ruleId === 'no-restricted-imports');
      expect(hits.length, `expected 0 hits for ${c.filePath}`).toBe(0);
    }
  });

  it('treats explicit any as error in src/ and warning in tests/', async () => {
    const srcRes = await eslint.lintText('export const x: any = 1;\n', { filePath: 'src/x.ts' });
    const srcAny = srcRes[0].messages.find((m) => m.ruleId === '@typescript-eslint/no-explicit-any');
    expect(srcAny).toBeDefined();
    expect((srcAny as { severity?: number })?.severity).toBe(2);

    const testRes = await eslint.lintText('export const x: any = 1;\n', { filePath: 'tests/x.ts' });
    const testAny = testRes[0].messages.find((m) => m.ruleId === '@typescript-eslint/no-explicit-any');
    expect(testAny).toBeDefined();
    expect((testAny as { severity?: number })?.severity).toBe(1);
  });

  it('011 AC-03: enforces max-lines <= 500 on new files under src/', async () => {
    const bloat = Array.from({ length: 600 }, (_, i) => `export const v${i} = ${i};`).join('\n');
    const res = await eslint.lintText(bloat, { filePath: 'src/shared/generated-bloat.ts' });
    const hit = res[0].messages.find((m) => m.ruleId === 'max-lines');
    expect(hit).toBeDefined();
    expect((hit as { severity?: number })?.severity).toBe(2);
  });
});
