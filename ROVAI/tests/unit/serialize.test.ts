import { describe, it, expect } from 'vitest';
import { serializePage, getContent } from '../../src/content/serialize';

function makePage(html: string): Document {
  // jsdom is registered as the vitest environment via vitest.config.ts
  document.body.innerHTML = html;
  return document;
}

describe('serializePage', () => {
  it('classifies a button as BUTTON with interactive=true', () => {
    makePage(`<div><button id="x" aria-label="Go">Click me</button></div>`);
    const out = serializePage({ root: document.body });
    expect(out.children).toBeDefined();
    const btn = findById(out, 'x');
    expect(btn).toBeDefined();
    expect(btn!.type).toBe('BUTTON');
    expect(btn!.interactive).toBe(true);
    expect(btn!.id).toBe('x');
    expect(btn!.ariaLabel).toBe('Go');
  });

  it('includes input elements', () => {
    makePage(`<form><input id="email" type="text" name="email" placeholder="you@x"/></form>`);
    const out = serializePage({ root: document.body });
    const input = findById(out, 'email');
    expect(input).toBeDefined();
    expect(input!.type).toBe('INPUT');
    expect(input!.interactive).toBe(true);
  });

  it('skips script and style elements', () => {
    makePage(`<div>visible</div><script>window.__x = 1;</script><style>.x{}</style>`);
    const out = serializePage({ root: document.body });
    // script/style should not appear anywhere in the tree (and their text must
    // not leak via ancestor .text fields)
    const collectText = (n: any, acc: string[] = []): string[] => {
      if (n.text) acc.push(n.text);
      for (const c of n.children ?? []) collectText(c, acc);
      return acc;
    };
    const allText = collectText(out).join(' ');
    expect(allText).not.toContain('window.__x');
    expect(allText).not.toContain('.x{}');
  });

  it('marks an element as interactive when tabindex >= 0', () => {
    makePage(`<div id="t" tabindex="0">focusable</div>`);
    const out = serializePage({ root: document.body });
    const t = findById(out, 't');
    expect(t!.interactive).toBe(true);
  });

  it('produces a tree with href on anchor elements', () => {
    makePage(`<a id="lnk" href="https://example.com">link</a>`);
    const out = serializePage({ root: document.body });
    const a = findById(out, 'lnk');
    expect(a).toBeDefined();
    expect(a!.type).toBe('LINK');
    expect(a!.href).toBe('https://example.com');
  });
});

describe('getContent', () => {
  it('returns url + title + innerText + structured', () => {
    makePage(`<main><h1>Hello</h1><p>world</p></main>`);
    document.title = 'Test Page';
    const content = getContent();
    expect(content.url).toMatch(/.+/);
    expect(content.title).toBe('Test Page');
    expect(content.innerText.length).toBeGreaterThan(0);
    expect(content.innerText).toContain('Hello');
    expect(content.innerText).toContain('world');
    expect(content.structured).toBeDefined();
    expect(content.structured.type).toBe('BODY');
  });
});

describe('collectPageImages', () => {
  it('excludes recommendation and sidebar thumbnails', async () => {
    const { collectPageImages } = await import('../../src/content/serialize');
    makePage(`
      <article>
        <h1>Article</h1>
        <img src="https://example.com/diagram.png" width="400" height="300" alt="Architecture Diagram" />
      </article>
      <div id="related">
        <div class="ytd-compact-video-renderer">
          <img src="https://example.com/unrelated-thumbnail.jpg" width="320" height="180" alt="Unrelated Recommended Video" />
        </div>
      </div>
      <div class="ytd-thumbnail">
        <img src="https://example.com/another-thumb.jpg" width="320" height="180" alt="Another thumb" />
      </div>
    `);
    const images = collectPageImages(document);
    expect(images).toHaveLength(1);
    expect(images[0].src).toBe('https://example.com/diagram.png');
    expect(images[0].alt).toBe('Architecture Diagram');
  });
});

function findById(node: any, id: string): any | undefined {
  if (node.id === id) return node;
  for (const c of node.children ?? []) {
    const f = findById(c, id);
    if (f) return f;
  }
  return undefined;
}
