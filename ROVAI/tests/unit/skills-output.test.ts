import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  chainTargets,
  serializeChainRows,
  toCsv,
  toJsonSchema,
  validateOutput,
  type SkillOutputDef,
} from '../../src/shared/skills/output';
import { saveSkill, listSkills, SkillValidationError } from '../../src/shared/skills/registry';

describe('020 T-01 — skill structured output schema, validator, CSV, and chaining', () => {
  beforeEach(() => {
    (globalThis as Record<string, unknown>).chrome = {
      storage: {
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
      },
      runtime: { sendMessage: vi.fn(async () => {}) },
    };
  });

  const def: SkillOutputDef = {
    format: 'table',
    columns: [
      { name: 'product', type: 'text', required: true, description: '' },
      { name: 'price', type: 'number', required: true, description: '' },
      { name: 'tier', type: 'enum', required: false, description: '', options: ['pro', 'std'] },
    ],
  };

  it('AC-02: generates JSON Schema and flags missing required cells without discarding rows, while rejecting bad types', () => {
    const schema = toJsonSchema(def);
    expect(JSON.stringify(schema)).toContain('"required":["product","price"]');

    const withMissing = validateOutput(def, {
      rows: [
        { product: 'Drone X', price: 799, tier: 'pro' },
        { product: '', price: 199, tier: 'std' },
      ],
    });
    expect(withMissing.ok).toBe(true);
    expect(withMissing.rows).toHaveLength(2);
    expect(withMissing.missingCount).toBe(1);
    expect(withMissing.missing).toEqual([{ row: 1, col: 'product' }]);

    const badType = validateOutput(def, {
      rows: [{ product: 'Drone X', price: 'not-a-number', tier: 'invalid-tier' }],
    });
    expect(badType.ok).toBe(false);
    expect(badType.errors.some((e) => e.includes('price: expected number at row 1'))).toBe(true);
    expect(badType.errors.some((e) => e.includes('tier: expected one of'))).toBe(true);
  });

  it('AC-04: exports RFC 4180 CSV with UTF-8 BOM, CRLF, Arabic, quotes, and formula injection neutralization', () => {
    const csv = toCsv(def.columns, [
      { product: '=SUM(1,2)', price: 100, tier: 'std' },
      { product: 'طائرة "سريعة", الجيل 2', price: 250, tier: 'pro' },
      { product: '+cmd', price: 50, tier: 'std' },
    ]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain(`"'=SUM(1,2)",100,std`);
    expect(csv).toContain('"طائرة ""سريعة"", الجيل 2",250,pro');
    expect(csv).toContain("'+cmd,50,std");
  });

  it('AC-05 & AC-06: filters chain targets, caps 64 KB payloads, and blocks duplicate column names on save', async () => {
    const targets = chainTargets(
      [
        { id: 's1', enabled: true, args: [{ name: 'rows' }] },
        { id: 's2', enabled: true, args: [{ name: 'product' }, { name: 'price' }] },
        { id: 's3', enabled: true, args: [{ name: 'unmatched_arg' }] },
        { id: 's4', enabled: false, args: [{ name: 'rows' }] },
      ],
      def.columns,
    );
    expect(targets.map((t) => t.id)).toEqual(['s1', 's2']);

    const bigRows = Array.from({ length: 1500 }, (_, i) => ({
      product: `Item_${i}_${'x'.repeat(60)}`,
      price: i,
    }));
    const serialized = serializeChainRows(bigRows);
    expect(serialized.json.length).toBeLessThanOrEqual(64 * 1024);
    expect(serialized.truncatedCount).toBeGreaterThan(0);

    const before = await listSkills();
    await expect(
      saveSkill({
        slug: 'dup-cols',
        name: 'Dup Cols',
        invocation: 'user',
        kind: 'prompt',
        instructions: 'Extract',
        output: {
          format: 'table',
          columns: [
            { name: 'price', type: 'number', required: true, description: '' },
            { name: 'price', type: 'text', required: false, description: '' },
          ],
        },
      }),
    ).rejects.toBeInstanceOf(SkillValidationError);
    const after = await listSkills();
    expect(after.map((s) => s.slug)).toEqual(before.map((s) => s.slug));
  });
});
