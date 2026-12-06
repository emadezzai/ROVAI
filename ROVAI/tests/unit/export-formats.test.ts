import { describe, it, expect } from 'vitest';

import { crc32, zipSync } from '../../src/shared/export/zip';
import { parseBlocks, parseInline, tablesOf } from '../../src/shared/export/blocks';
import { markdownToDocx } from '../../src/shared/export/docx';
import { rowsToXlsx, rowsToCsv, columnName } from '../../src/shared/export/xlsx';
import {
  transcriptToMarkdown,
  transcriptToRows,
  suggestFileName,
} from '../../src/shared/export/transcript';
import { xmlEscape, isRtlText } from '../../src/shared/export/xml';

// Reads back a STORE-only zip: entry name -> UTF-8 content.
function readZip(bytes: Uint8Array): Record<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const out: Record<string, string> = {};
  let offset = 0;
  while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const size = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
    const start = offset + 30 + nameLen + extraLen;
    out[name] = decoder.decode(bytes.subarray(start, start + size));
    offset = start + size;
  }
  return out;
}

describe('zip writer', () => {
  it('matches the reference CRC-32 of "123456789"', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('round-trips entries, including UTF-8 content', () => {
    const zip = zipSync([
      { name: 'a.txt', data: 'hello' },
      { name: 'dir/b.txt', data: 'مرحبا' },
    ]);
    expect(readZip(zip)).toEqual({ 'a.txt': 'hello', 'dir/b.txt': 'مرحبا' });
  });

  it('ends with the end-of-central-directory record naming every entry', () => {
    const zip = zipSync([{ name: 'a', data: 'x' }, { name: 'b', data: 'y' }]);
    const tail = new DataView(zip.buffer, zip.byteLength - 22);
    expect(tail.getUint32(0, true)).toBe(0x06054b50);
    expect(tail.getUint16(10, true)).toBe(2);
  });
});

describe('markdown blocks', () => {
  it('splits headings, bullets, quotes, code and tables', () => {
    const md = [
      '# Title',
      '',
      'A paragraph.',
      '',
      '- one',
      '- two',
      '',
      '> quoted',
      '',
      '```',
      'code();',
      '```',
      '',
      '| a | b |',
      '| --- | --- |',
      '| 1 | 2 |',
    ].join('\n');
    expect(parseBlocks(md).map((b) => b.type)).toEqual([
      'heading',
      'para',
      'bullet',
      'bullet',
      'quote',
      'code',
      'table',
    ]);
  });

  it('parses bold and inline code into runs', () => {
    expect(parseInline('a **b** and `c`')).toEqual([
      { text: 'a ' },
      { text: 'b', bold: true },
      { text: ' and ' },
      { text: 'c', code: true },
    ]);
  });

  it('extracts every table', () => {
    const md = '| x |\n| --- |\n| 1 |\n\ntext\n\n| y |\n| --- |\n| 2 |';
    expect(tablesOf(md)).toEqual([[['x'], ['1']], [['y'], ['2']]]);
  });
});

describe('docx export', () => {
  const docx = markdownToDocx(
    '# عنوان\n\nنص **غامق**\n\n| a | b |\n| --- | --- |\n| 1 | 2 |',
    { title: 'My export' },
  );
  const parts = readZip(docx);

  it('writes the three parts Word needs to open the file', () => {
    expect(Object.keys(parts).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'word/document.xml',
    ]);
  });

  it('marks Arabic paragraphs right-to-left', () => {
    expect(parts['word/document.xml']).toContain('<w:bidi/>');
    expect(parts['word/document.xml']).toContain('<w:rtl/>');
  });

  it('keeps the title, bold runs and the table', () => {
    const doc = parts['word/document.xml'];
    expect(doc).toContain('My export');
    expect(doc).toContain('<w:b/>');
    expect(doc).toContain('<w:tbl>');
  });

  it('escapes XML-hostile characters', () => {
    const doc = readZip(markdownToDocx('a < b & "c"'))['word/document.xml'];
    expect(doc).toContain('a &lt; b &amp; &quot;c&quot;');
  });
});

describe('xlsx export', () => {
  const parts = readZip(rowsToXlsx([['name', 'qty'], ['قلم', '3']], { sheetName: 'Data' }));

  it('writes the five parts Excel needs', () => {
    expect(Object.keys(parts).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
    ]);
  });

  it('writes text as inline strings and numbers as numbers', () => {
    const sheet = parts['xl/worksheets/sheet1.xml'];
    expect(sheet).toContain('<c r="A1" t="inlineStr"><is><t xml:space="preserve">name</t></is></c>');
    expect(sheet).toContain('<c r="B2"><v>3</v></c>');
    expect(sheet).toContain('ref="A1:B2"');
  });

  it('names the sheet', () => {
    expect(parts['xl/workbook.xml']).toContain('name="Data"');
  });

  it('numbers columns past Z', () => {
    expect([columnName(0), columnName(25), columnName(26), columnName(701)]).toEqual([
      'A',
      'Z',
      'AA',
      'ZZ',
    ]);
  });

  it('quotes CSV cells containing separators and starts with a BOM', () => {
    const csv = rowsToCsv([['a', 'b,c'], ['say "hi"', 'x\ny']]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"b,c"');
    expect(csv).toContain('"say ""hi"""');
  });
});

describe('transcript formatting', () => {
  const turns = [
    { role: 'user', content: 'ما هذا؟' },
    { role: 'assistant', content: 'شرح.' },
    { role: 'tool', content: 'ignored' },
    { role: 'assistant', content: '   ' },
  ];

  it('renders only real turns, with speaker headings', () => {
    const md = transcriptToMarkdown(turns, { title: 'عنوان', locale: 'ar' });
    expect(md).toContain('# عنوان');
    expect(md).toContain('## أنت');
    expect(md).toContain('## ROVAI');
    expect(md).not.toContain('ignored');
  });

  it('falls back to one row per turn when there is no table', () => {
    const rows = transcriptToRows(turns, { locale: 'en' });
    expect(rows[0]).toEqual(['#', 'Role', 'Time', 'Message']);
    expect(rows).toHaveLength(3);
  });

  it('prefers the markdown tables in the conversation', () => {
    const rows = transcriptToRows(
      [{ role: 'assistant', content: '| a | b |\n| --- | --- |\n| 1 | 2 |' }],
      { locale: 'en' },
    );
    expect(rows).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('builds a dated filename from the title', () => {
    expect(
      suggestFileName({ title: 'Plan: work/2026' }, 'docx', new Date('2026-09-08T10:00:00Z')),
    ).toBe('Plan work 2026 2026-09-08.docx');
  });
});

describe('xml helpers', () => {
  it('escapes and strips control characters', () => {
    expect(xmlEscape('a<b>&"')).toBe('a&lt;b&gt;&amp;&quot;');
  });

  it('detects Arabic text', () => {
    expect(isRtlText('مرحبا')).toBe(true);
    expect(isRtlText('hello')).toBe(false);
  });
});
