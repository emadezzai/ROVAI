// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { siphonMainWorldFn } from '../../src/background/capture/siphon';
import { extractJsonLd, getContent } from '../../src/content/serialize';

const w = window as unknown as Record<string, unknown>;

beforeEach(() => {
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  delete w.__NEXT_DATA__;
  delete w.__APOLLO_STATE__;
});

describe('hydration siphon', () => {
  it('captures framework globals from the main world', () => {
    w.__NEXT_DATA__ = { props: { pageProps: { title: 'Hi' } } };
    w.__APOLLO_STATE__ = { 'Post:1': { title: 'x' } };
    const out = siphonMainWorldFn();
    const next = out.__NEXT_DATA__ as { props: { pageProps: { title: string } } };
    expect(next.props.pageProps.title).toBe('Hi');
    expect(out.__APOLLO_STATE__).toBeTruthy();
  });

  it('returns empty when no globals exist', () => {
    expect(siphonMainWorldFn()).toEqual({});
  });

  it('truncates megabyte-sized blobs to a bounded string', () => {
    w.__NEXT_DATA__ = { data: 'x'.repeat(50_000) };
    const out = siphonMainWorldFn();
    const v = out.__NEXT_DATA__ as string;
    expect(typeof v).toBe('string');
    expect(v.length).toBeLessThanOrEqual(20_000);
  });
});

describe('json-ld extraction', () => {
  it('parses ld+json blocks into getContent', () => {
    document.head.innerHTML = `
      <script type="application/ld+json">{"@type":"Article","headline":"Test"}</script>
      <script type="application/ld+json">not valid json</script>`;
    const content = getContent();
    expect(content.jsonLd).toHaveLength(1);
    expect((content.jsonLd![0] as { headline: string }).headline).toBe('Test');
  });

  it('omits jsonLd when absent', () => {
    expect(getContent().jsonLd).toBeUndefined();
  });

  it('extractJsonLd skips malformed blocks', () => {
    document.head.innerHTML = `<script type="application/ld+json">}{</script>`;
    expect(extractJsonLd(document)).toEqual([]);
  });
});
