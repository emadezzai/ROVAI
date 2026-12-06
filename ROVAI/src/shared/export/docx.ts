// Markdown → .docx (minimal WordprocessingML).
//
// Word only needs [Content_Types].xml, _rels/.rels and word/document.xml to open
// a file, so formatting is applied directly on the runs rather than through a
// styles part. Arabic paragraphs get w:bidi so Word lays them out right-to-left.

import { parseBlocks, runsToText, type Block, type InlineRun } from './blocks';
import { xmlEscape, isRtlText } from './xml';
import { zipSync } from './zip';

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface RunStyle {
  bold?: boolean;
  code?: boolean;
  size?: number; // half-points
  color?: string;
}

function runXml(text: string, style: RunStyle, rtl: boolean): string {
  const props: string[] = [];
  if (style.bold) props.push('<w:b/><w:bCs/>');
  if (style.code) props.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>');
  if (style.size) props.push(`<w:sz w:val="${style.size}"/><w:szCs w:val="${style.size}"/>`);
  if (style.color) props.push(`<w:color w:val="${style.color}"/>`);
  if (rtl) props.push('<w:rtl/>');
  const rPr = props.length ? `<w:rPr>${props.join('')}</w:rPr>` : '';
  // Line breaks inside a run have to be explicit <w:br/> elements.
  const parts = String(text).split('\n');
  const body = parts
    .map((part, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${xmlEscape(part)}</w:t>`)
    .join('');
  return `<w:r>${rPr}${body}</w:r>`;
}

function paragraphXml(runs: InlineRun[], opts: { style?: RunStyle; indent?: number; prefix?: string } = {}): string {
  const text = runs.map((r) => r.text).join('');
  const rtl = isRtlText(text);
  const pProps: string[] = [];
  if (rtl) pProps.push('<w:bidi/>');
  pProps.push(`<w:jc w:val="${rtl ? 'right' : 'left'}"/>`);
  if (opts.indent) pProps.push(`<w:ind w:${rtl ? 'right' : 'left'}="${opts.indent}"/>`);
  pProps.push('<w:spacing w:after="120"/>');
  const body =
    (opts.prefix ? runXml(opts.prefix, opts.style ?? {}, rtl) : '') +
    runs.map((r) => runXml(r.text, { ...opts.style, bold: r.bold || opts.style?.bold, code: r.code }, rtl)).join('');
  return `<w:p><w:pPr>${pProps.join('')}</w:pPr>${body || runXml('', {}, rtl)}</w:p>`;
}

function tableXml(rows: string[][]): string {
  const width = Math.max(...rows.map((r) => r.length), 1);
  const rtl = isRtlText(rows.flat().join(' '));
  const borders =
    '<w:tblBorders>' +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map((side) => `<w:${side} w:val="single" w:sz="4" w:color="BFBFBF"/>`)
      .join('') +
    '</w:tblBorders>';
  const body = rows
    .map((row, rowIndex) => {
      const cells = Array.from({ length: width }, (_, i) => row[i] ?? '')
        .map(
          (cell) =>
            `<w:tc><w:tcPr><w:tcW w:w="${Math.floor(9360 / width)}" w:type="dxa"/></w:tcPr>` +
            paragraphXml([{ text: cell }], { style: { bold: rowIndex === 0 } }) +
            '</w:tc>',
        )
        .join('');
      return `<w:tr>${cells}</w:tr>`;
    })
    .join('');
  return `<w:tbl><w:tblPr>${rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="0" w:type="auto"/>${borders}</w:tblPr>${body}</w:tbl>`;
}

function blockXml(block: Block): string {
  switch (block.type) {
    case 'heading': {
      const size = block.level === 1 ? 36 : block.level === 2 ? 30 : 26;
      return paragraphXml(block.runs, { style: { bold: true, size } });
    }
    case 'bullet':
      return paragraphXml(block.runs, { indent: 360, prefix: block.ordered ? '– ' : '• ' });
    case 'quote':
      return paragraphXml(block.runs, { indent: 360, style: { color: '666666' } });
    case 'code':
      return paragraphXml([{ text: block.text }], { style: { code: true, size: 18 } });
    case 'table':
      return tableXml(block.rows) + '<w:p/>';
    case 'rule':
      return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:color="D0D0D0"/></w:pBdr></w:pPr></w:p>';
    default:
      return paragraphXml(block.runs);
  }
}

export interface DocxOptions {
  title?: string;
  subtitle?: string;
  now?: Date;
}

export function markdownToDocx(markdown: string, opts: DocxOptions = {}): Uint8Array {
  const blocks = parseBlocks(markdown);
  const head: string[] = [];
  if (opts.title) {
    head.push(paragraphXml([{ text: opts.title }], { style: { bold: true, size: 40 } }));
  }
  if (opts.subtitle) {
    head.push(paragraphXml([{ text: opts.subtitle }], { style: { size: 18, color: '777777' } }));
  }

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${head.join('')}${blocks
    .map(blockXml)
    .join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;

  return zipSync(
    [
      { name: '[Content_Types].xml', data: CONTENT_TYPES },
      { name: '_rels/.rels', data: RELS },
      { name: 'word/document.xml', data: document },
    ],
    opts.now,
  );
}

export { runsToText };
