// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { extractPageMetadata } from '../../src/background/capture/metadata-injection';

describe('12.T3 — Page Metadata Extraction', () => {
  it('extracts complete metadata from DOM elements', () => {
    document.title = 'Test Title - ROVAI';
    document.documentElement.lang = 'en';

    // Meta description
    const metaDesc = document.createElement('meta');
    metaDesc.name = 'description';
    metaDesc.content = 'A powerful AI browsing assistant';
    document.head.appendChild(metaDesc);

    // OpenGraph image
    const ogImg = document.createElement('meta');
    ogImg.setAttribute('property', 'og:image');
    ogImg.content = 'https://rovai.app/preview.png';
    document.head.appendChild(ogImg);

    // Viewport
    const vp = document.createElement('meta');
    vp.name = 'viewport';
    vp.content = 'width=device-width, initial-scale=1.0';
    document.head.appendChild(vp);

    // Theme color
    const tc = document.createElement('meta');
    tc.name = 'theme-color';
    tc.content = '#1a1a2e';
    document.head.appendChild(tc);

    // Favicon
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.href = 'https://rovai.app/favicon.ico';
    document.head.appendChild(icon);

    // Canonical link
    const canon = document.createElement('link');
    canon.rel = 'canonical';
    canon.href = 'https://rovai.app/canonical';
    document.head.appendChild(canon);

    const meta = extractPageMetadata();

    expect(meta.title).toBe('Test Title - ROVAI');
    expect(meta.lang).toBe('en');
    expect(meta.description).toBe('A powerful AI browsing assistant');
    expect(meta.ogImage).toBe('https://rovai.app/preview.png');
    expect(meta.viewport).toBe('width=device-width, initial-scale=1.0');
    expect(meta.themeColor).toBe('#1a1a2e');
    expect(meta.favicon).toContain('favicon.ico');
    expect(meta.canonical).toContain('canonical');
  });
});
