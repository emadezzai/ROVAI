import { z } from 'zod';

export const COLUMN_NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;
export const MAX_OUTPUT_COLUMNS = 20;
export const MAX_OUTPUT_ROWS = 2000;
export const MAX_CHAIN_BYTES = 64 * 1024;

export const ColumnTypeSchema = z.enum(['text', 'number', 'enum', 'bool', 'link', 'date']);
export type ColumnType = z.infer<typeof ColumnTypeSchema>;

export const ColumnSchema = z.object({
  name: z.string().regex(COLUMN_NAME_RE, 'lowercase identifier starting with a letter'),
  type: ColumnTypeSchema.default('text'),
  required: z.boolean().default(false),
  description: z.string().default(''),
  options: z.array(z.string()).optional(),
});
export type OutputColumn = z.infer<typeof ColumnSchema>;

export const OutputDefSchema = z.object({
  format: z.enum(['text', 'table', 'json']).default('text'),
  columns: z.array(ColumnSchema).max(MAX_OUTPUT_COLUMNS).default([]),
  schema: z.record(z.string(), z.unknown()).optional(),
});
export type SkillOutputDef = z.infer<typeof OutputDefSchema>;

export interface MissingCell {
  row: number;
  col: string;
}

export interface OutputValidationResult {
  ok: boolean;
  rows: Array<Record<string, unknown>>;
  missing: MissingCell[];
  missingCount: number;
  errors: string[];
  truncated?: boolean;
}

export function validateOutputDef(def: SkillOutputDef): string | null {
  if (def.columns.length > MAX_OUTPUT_COLUMNS) {
    return `At most ${MAX_OUTPUT_COLUMNS} output columns are allowed.`;
  }
  const seen = new Set<string>();
  for (let i = 0; i < def.columns.length; i++) {
    const c = def.columns[i];
    if (!COLUMN_NAME_RE.test(c.name)) {
      return `Invalid column name "${c.name}" at column ${i + 1}: use ^[a-z][a-z0-9_]{0,31}$.`;
    }
    if (seen.has(c.name)) {
      return `Duplicate column name "${c.name}".`;
    }
    seen.add(c.name);
    if (c.type === 'enum' && (!c.options || c.options.length === 0)) {
      return `Enum column "${c.name}" requires at least one option.`;
    }
  }
  if (def.format === 'table' && def.columns.length === 0) {
    return 'Table output requires at least one column.';
  }
  return null;
}

export function toJsonSchema(def: SkillOutputDef): Record<string, unknown> {
  if (def.format === 'json' && def.schema) {
    return {
      type: 'object',
      properties: { data: def.schema },
      required: ['data'],
    };
  }

  const itemProps: Record<string, unknown> = {};
  const requiredCols: string[] = [];

  for (const col of def.columns) {
    const desc = col.description || undefined;
    if (col.type === 'number') {
      itemProps[col.name] = { type: 'number', ...(desc ? { description: desc } : {}) };
    } else if (col.type === 'bool') {
      itemProps[col.name] = { type: 'boolean', ...(desc ? { description: desc } : {}) };
    } else if (col.type === 'enum' && col.options?.length) {
      itemProps[col.name] = { type: 'string', enum: col.options, ...(desc ? { description: desc } : {}) };
    } else if (col.type === 'link') {
      itemProps[col.name] = { type: 'string', format: 'uri', ...(desc ? { description: desc } : {}) };
    } else if (col.type === 'date') {
      itemProps[col.name] = { type: 'string', format: 'date', ...(desc ? { description: desc } : {}) };
    } else {
      itemProps[col.name] = { type: 'string', ...(desc ? { description: desc } : {}) };
    }
    if (col.required) requiredCols.push(col.name);
  }

  return {
    type: 'object',
    properties: {
      rows: {
        type: 'array',
        items: {
          type: 'object',
          properties: itemProps,
          ...(requiredCols.length > 0 ? { required: requiredCols } : {}),
        },
      },
    },
    required: ['rows'],
  };
}

function isEmptyCell(v: unknown): boolean {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
}

function validateCellType(col: OutputColumn, value: unknown, rowIndex: number): string | null {
  if (col.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return `${col.name}: expected number at row ${rowIndex + 1}`;
    }
    return null;
  }
  if (col.type === 'bool') {
    if (typeof value !== 'boolean') {
      return `${col.name}: expected boolean at row ${rowIndex + 1}`;
    }
    return null;
  }
  if (col.type === 'enum') {
    if (typeof value !== 'string' || !col.options?.includes(value)) {
      return `${col.name}: expected one of [${(col.options ?? []).join(', ')}] at row ${rowIndex + 1}`;
    }
    return null;
  }
  if (col.type === 'link') {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) {
      return `${col.name}: expected http(s) URL at row ${rowIndex + 1}`;
    }
    return null;
  }
  if (col.type === 'date') {
    if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
      return `${col.name}: expected date string at row ${rowIndex + 1}`;
    }
    return null;
  }
  if (typeof value !== 'string') {
    return `${col.name}: expected string at row ${rowIndex + 1}`;
  }
  return null;
}

export function validateOutput(def: SkillOutputDef, input: unknown): OutputValidationResult {
  const errors: string[] = [];
  const missing: MissingCell[] = [];

  if (def.format === 'json') {
    const raw =
      input && typeof input === 'object' && 'data' in (input as Record<string, unknown>)
        ? (input as { data: unknown }).data
        : input;
    if (!raw || typeof raw !== 'object') {
      return {
        ok: false,
        rows: [],
        missing: [],
        missingCount: 0,
        errors: ['Expected a JSON object under "data"'],
      };
    }
    const obj = raw as Record<string, unknown>;
    for (const col of def.columns) {
      const val = obj[col.name];
      if (isEmptyCell(val)) {
        if (col.required) missing.push({ row: 0, col: col.name });
        continue;
      }
      const err = validateCellType(col, val, 0);
      if (err) errors.push(err);
    }
    return { ok: errors.length === 0, rows: [obj], missing, missingCount: missing.length, errors };
  }

  let rawRows: unknown[] = [];
  if (Array.isArray(input)) {
    rawRows = input;
  } else if (input && typeof input === 'object' && Array.isArray((input as { rows?: unknown }).rows)) {
    rawRows = (input as { rows: unknown[] }).rows;
  } else {
    return {
      ok: false,
      rows: [],
      missing: [],
      missingCount: 0,
      errors: ['Expected "rows" array in skill_output input'],
    };
  }

  const truncated = rawRows.length > MAX_OUTPUT_ROWS;
  const bounded = rawRows.slice(0, MAX_OUTPUT_ROWS);
  const sanitizedRows: Array<Record<string, unknown>> = [];

  for (let i = 0; i < bounded.length; i++) {
    const row = bounded[i];
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      errors.push(`Row ${i + 1} must be an object`);
      continue;
    }
    const rec = row as Record<string, unknown>;
    const clean: Record<string, unknown> = {};
    for (const col of def.columns) {
      const val = rec[col.name];
      if (isEmptyCell(val)) {
        if (col.required) missing.push({ row: i, col: col.name });
        clean[col.name] = '';
        continue;
      }
      const err = validateCellType(col, val, i);
      if (err) errors.push(err);
      clean[col.name] = val;
    }
    sanitizedRows.push(clean);
  }

  return {
    ok: errors.length === 0,
    rows: sanitizedRows,
    missing,
    missingCount: missing.length,
    errors,
    ...(truncated ? { truncated } : {}),
  };
}

function escapeCsvCell(raw: unknown): string {
  let str = raw === undefined || raw === null ? '' : String(raw);
  // Mitigate spreadsheet formula injection
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(columns: Pick<OutputColumn, 'name'>[], rows: Array<Record<string, unknown>>): string {
  const header = columns.map((c) => escapeCsvCell(c.name)).join(',');
  const lines = [header];
  for (const r of rows) {
    lines.push(columns.map((c) => escapeCsvCell(r[c.name])).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function chainTargets<T extends { id: string; enabled?: boolean; args?: Array<{ name: string }> }>(
  skills: T[],
  columns: Pick<OutputColumn, 'name'>[],
): T[] {
  const colNames = new Set(columns.map((c) => c.name));
  colNames.add('rows');
  return skills.filter((s) => {
    if (s.enabled === false) return false;
    const args = s.args ?? [];
    return args.length > 0 && args.every((a) => colNames.has(a.name));
  });
}

export function serializeChainRows(rows: Array<Record<string, unknown>>): {
  json: string;
  truncatedCount: number;
} {
  let slice = rows.slice(0, MAX_OUTPUT_ROWS);
  let json = JSON.stringify(slice);
  while (json.length > MAX_CHAIN_BYTES && slice.length > 1) {
    slice = slice.slice(0, Math.max(1, Math.floor(slice.length * 0.75)));
    json = JSON.stringify(slice);
  }
  return { json, truncatedCount: rows.length - slice.length };
}
