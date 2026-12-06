import { describe, it, expect } from 'vitest';
import { splitRichContent } from '../../src/sidecar/lib/richContent';

function htmlOf(text: string): string {
  return splitRichContent(text)
    .map((s) => (s.kind === 'md' ? s.html : ''))
    .join('\n');
}

describe('Obsidian-style callouts', () => {
  it('renders a basic callout with default title and styled body', () => {
    const html = htmlOf('Intro\n\n> [!warning]\n> This is **dangerous**.');
    expect(html).toContain('class="callout callout-foldable"');
    expect(html).toContain('data-callout="warning"');
    expect(html).toContain('Warning');
    expect(html).toContain('<strong>dangerous</strong>');
    expect(html).toContain('callout-content');
    expect(html).not.toContain('<blockquote');
  });

  it('renders a custom title after the marker', () => {
    const html = htmlOf('> [!tip] نصيحة مهمة\n> body text');
    expect(html).toContain('data-callout="tip"');
    expect(html).toContain('نصيحة مهمة');
  });

  it('renders standard callouts open by default so summaries/lessons are directly readable (مفرود)', () => {
    const html = htmlOf('> [!abstract] الزبدة\n> محتوى الدرس بدون طي');
    expect(html).toContain('<details class="callout callout-foldable" data-callout="abstract" open="">');
    expect(html).toContain('الزبدة');
    expect(html).toContain('محتوى الدرس بدون طي');
  });

  it('renders + as a foldable-open <details open>', () => {
    const html = htmlOf('> [!example]+\n> collapsible body');
    expect(html).toContain('<details class="callout callout-foldable" data-callout="example" open="">');
    expect(html).toContain('<summary class="callout-title"');
    expect(html).toContain('collapsible body');
  });

  it('renders - as a foldable-closed <details>', () => {
    const html = htmlOf('> [!faq]-\n> hidden answer');
    expect(html).toContain('<details class="callout callout-foldable" data-callout="question">');
    expect(html).not.toContain('open>');
  });

  it('maps aliases to canonical types', () => {
    expect(htmlOf('> [!tldr]\n> x')).toContain('data-callout="abstract"');
    expect(htmlOf('> [!tldr]\n> x')).toContain('TL;DR');
    expect(htmlOf('> [!error]\n> x')).toContain('data-callout="danger"');
    expect(htmlOf('> [!cite]\n> x')).toContain('data-callout="quote"');
  });

  it('supports nested callouts via >>', () => {
    const html = htmlOf('> [!note]\n> outer\n> > [!warning]\n> > inner');
    const first = html.indexOf('data-callout="note"');
    const second = html.indexOf('data-callout="warning"');
    expect(first).toBeGreaterThan(-1);
    expect(second).toBeGreaterThan(first);
    expect(html).toContain('inner');
  });

  it('does not turn a [!type] line inside a blockquote into a callout', () => {
    const html = htmlOf('> first line\n> [!note] not a header\n> tail');
    expect(html).toContain('<blockquote dir="ltr">');
    expect(html).not.toContain('callout-content');
  });

  it('leaves plain blockquotes untouched', () => {
    const html = htmlOf('> just a quote\n> second line');
    expect(html).toContain('<blockquote dir="ltr">');
    expect(html).not.toContain('class="callout"');
  });

  it('handles a callout with no body', () => {
    const html = htmlOf('> [!info]');
    expect(html).toContain('data-callout="info"');
    expect(html).not.toContain('callout-content');
  });
});
