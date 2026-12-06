import type { PageMetadata } from './types';

export function extractPageMetadata(): PageMetadata {
  const meta: PageMetadata = {};
  if (typeof document === 'undefined') return meta;

  meta.title = document.title;
  meta.url = typeof location !== 'undefined' ? location.href : undefined;

  const descEl = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
  if (descEl) meta.description = descEl.content;

  const ogEl = document.querySelector('meta[property="og:image"]') as HTMLMetaElement | null;
  if (ogEl) meta.ogImage = ogEl.content;

  meta.lang = document.documentElement?.lang;
  meta.charset = document.characterSet;

  const vpEl = document.querySelector('meta[name="viewport"]') as HTMLMetaElement | null;
  if (vpEl) meta.viewport = vpEl.content;

  const tcEl = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
  if (tcEl) meta.themeColor = tcEl.content;

  const favEl = document.querySelector('link[rel*="icon"]') as HTMLLinkElement | null;
  if (favEl) meta.favicon = favEl.href;

  const canEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (canEl) meta.canonical = canEl.href;

  return meta;
}

export async function injectMetadata(tabId: number): Promise<PageMetadata> {
  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
    return extractPageMetadata();
  }

  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractPageMetadata,
    });
    return (result?.result as PageMetadata) || {};
  } catch {
    return {};
  }
}
