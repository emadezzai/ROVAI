// Rows → .xlsx (minimal SpreadsheetML).
//
// Cells are written as inline strings so the workbook needs no sharedStrings
// part; numeric-looking values are written as real numbers so Excel can sum
// them. Five parts is the smallest file Excel opens without repair prompts.

import { xmlEscape } from './xml';
import { zipSync } from './zip';

export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;

/** 0 → A, 25 → Z, 26 → AA … */
export function columnName(index: number): string {
  let n = index;
  let name = '';
  do {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return name;
}

function isNumeric(value: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(value.trim()) && value.trim().length < 16;
}

function cellXml(ref: string, raw: unknown): string {
  const value = raw == null ? '' : String(raw);
  if (!value) return '';
  if (isNumeric(value)) {
    return `<c r="${ref}"><v>${value.trim()}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

export interface XlsxOptions {
  sheetName?: string;
  now?: Date;
}

export function rowsToXlsx(rows: Array<Array<unknown>>, opts: XlsxOptions = {}): Uint8Array {
  const sheetName = (opts.sheetName || 'Sheet1').replace(/[\\/*?[\]:]/g, ' ').slice(0, 31) || 'Sheet1';
  const width = Math.max(1, ...rows.map((r) => r.length));

  const sheetRows = rows
    .map((row, r) => {
      const cells = Array.from({ length: row.length }, (_, c) =>
        cellXml(`${columnName(c)}${r + 1}`, row[c]),
      ).join('');
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join('');

  const dimension = rows.length ? `A1:${columnName(width - 1)}${rows.length}` : 'A1';
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="${dimension}"/><sheetData>${sheetRows}</sheetData></worksheet>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  return zipSync(
    [
      { name: '[Content_Types].xml', data: CONTENT_TYPES },
      { name: '_rels/.rels', data: RELS },
      { name: 'xl/workbook.xml', data: workbook },
      { name: 'xl/_rels/workbook.xml.rels', data: WORKBOOK_RELS },
      { name: 'xl/worksheets/sheet1.xml', data: sheet },
    ],
    opts.now,
  );
}

/** RFC-4180 CSV, with a BOM so Excel opens Arabic correctly on double-click. */
export function rowsToCsv(rows: Array<Array<unknown>>): string {
  const body = rows
    .map((row) =>
      row
        .map((cell) => {
          const value = cell == null ? '' : String(cell);
          return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
        })
        .join(','),
    )
    .join('\r\n');
  return `\ufeff${body}`;
}
