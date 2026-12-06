import type Anthropic from '@anthropic-ai/sdk';
import { createScopedLogger } from '../../../shared/logger';
import { MSG } from '../../../shared/ipc/types';

const log = createScopedLogger('handlers/chat/context');

export async function toImageBlock(att: {
  dataUrl?: string;
  url?: string;
}): Promise<Anthropic.ImageBlockParam | null> {
  let dataUrl = att.dataUrl;
  if (!dataUrl && att.url) {
    try {
      const resp = await fetch(att.url);
      const blob = await resp.blob();
      if (!blob.type.startsWith('image/')) return null;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      dataUrl = `data:${blob.type};base64,${btoa(bin)}`;
    } catch {
      return null;
    }
  }
  const m = dataUrl?.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!m) return null;
  return {
    type: 'image',
    source: {
      type: 'base64',
      media_type: m[1] as 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp',
      data: m[2],
    },
  };
}

export async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) return undefined;
  try {
    const focusedTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const fTab = focusedTabs.find((t) => t.url && !t.url.startsWith('chrome-extension://'));
    if (fTab) return fTab;

    const currentTabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const cTab = currentTabs.find((t) => t.url && !t.url.startsWith('chrome-extension://'));
    if (cTab) return cTab;

    const allTabs = await chrome.tabs.query({ active: true });
    return allTabs.find((t) => t.url && !t.url.startsWith('chrome-extension://')) || allTabs[0];
  } catch (err) {
    log.warn('Could not query active tab:', err);
    return undefined;
  }
}

export interface PageImageRef {
  src: string;
  alt: string;
  context: string;
}

export interface PageVideoRef {
  kind: 'video' | 'youtube' | 'vimeo';
  src: string;
  poster: string;
  title: string;
  context: string;
}

export async function getActivePageContent(tabId: number): Promise<{
  url: string;
  title: string;
  text: string;
  images: PageImageRef[];
  videos: PageVideoRef[];
}> {
  let url = '';
  let title = '';
  let text = '';
  let images: PageImageRef[] = [];
  let videos: PageVideoRef[] = [];

  // 1. Try content script messaging
  if (typeof chrome !== 'undefined' && chrome.tabs?.sendMessage) {
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: MSG.GET_CONTENT });
      if (res && res.ok) {
        url = res.url || '';
        title = res.title || '';
        text = res.innerText || '';
        images = Array.isArray(res.images) ? res.images : [];
        videos = Array.isArray(res.videos) ? res.videos : [];
        if (text) return { url, title, text, images, videos };
      }
    } catch {
      // Content script may not be ready or injected
    }
  }

  // 2. Fallback to chrome.scripting.executeScript
  if (typeof chrome !== 'undefined' && chrome.scripting?.executeScript) {
    try {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          const iconish = /\b(icon|logo|avatar|spinner|badge|emoji|sprite|favicon|pixel|beacon)\b/i;
          const imgs: Array<{ src: string; alt: string; context: string }> = [];
          const seen = new Set<string>();
          for (const el of Array.from(document.querySelectorAll('img'))) {
            if (imgs.length >= 14) break;
            const img = el as HTMLImageElement;
            let src = img.currentSrc || img.src || img.getAttribute('data-src') || '';
            if (!src) continue;
            try {
              src = new URL(src, location.href).href;
            } catch {
              continue;
            }
            if (!/^https?:/i.test(src) || seen.has(src)) continue;
            const r = img.getBoundingClientRect();
            const w = img.naturalWidth || r.width || 0;
            const h = img.naturalHeight || r.height || 0;
            if ((w && w < 100) || (h && h < 60)) continue;
            const alt = (img.getAttribute('alt') || '').trim();
            if (iconish.test(`${alt} ${img.getAttribute('class') || ''}`)) continue;
            const fig = img.closest('figure');
            let ctx =
              fig?.querySelector('figcaption')?.textContent?.replace(/\s+/g, ' ').trim() || '';
            if (!ctx) {
              const p = img.closest('p, li, section, article, div, main');
              const prev = p?.previousElementSibling;
              if (prev && /^H[1-6]$/.test(prev.tagName))
                ctx = (prev.textContent || '').replace(/\s+/g, ' ').trim();
              if (!ctx && p) ctx = (p.textContent || '').replace(/\s+/g, ' ').trim();
            }
            seen.add(src);
            imgs.push({ src, alt, context: ctx.slice(0, 200) });
          }

          const vids: Array<{ kind: string; src: string; poster: string; title: string; context: string }> = [];
          const vseen = new Set<string>();
          const embedOf = (raw: string): { kind: string; src: string } | null => {
            let u: URL;
            try {
              u = new URL(raw, location.href);
            } catch {
              return null;
            }
            const host = u.hostname.replace(/^www\./, '');
            if (/youtube(-nocookie)?\.com$/.test(host)) {
              const id = u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : u.searchParams.get('v');
              if (id) return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}` };
            }
            if (host === 'youtu.be' && u.pathname.length > 1)
              return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}` };
            if (/vimeo\.com$/.test(host)) {
              const id = u.pathname.split('/').filter(Boolean).pop();
              if (id && /^\d+$/.test(id)) return { kind: 'vimeo', src: `https://player.vimeo.com/video/${id}` };
            }
            return null;
          };
          for (const el of Array.from(document.querySelectorAll('video'))) {
            if (vids.length >= 6) break;
            const v = el as HTMLVideoElement;
            let s = v.currentSrc || v.src || v.querySelector('source')?.getAttribute('src') || '';
            if (!s) continue;
            try {
              s = new URL(s, location.href).href;
            } catch {
              continue;
            }
            if (!/^https?:/i.test(s) || vseen.has(s)) continue;
            vseen.add(s);
            let poster = v.getAttribute('poster') || '';
            try {
              poster = poster ? new URL(poster, location.href).href : '';
            } catch {
              poster = '';
            }
            vids.push({ kind: 'video', src: s, poster, title: (v.getAttribute('title') || '').trim(), context: '' });
          }
          for (const el of Array.from(document.querySelectorAll('iframe'))) {
            if (vids.length >= 6) break;
            const em = embedOf((el as HTMLIFrameElement).src || el.getAttribute('src') || '');
            if (!em || vseen.has(em.src)) continue;
            vseen.add(em.src);
            vids.push({ kind: em.kind, src: em.src, poster: '', title: (el.getAttribute('title') || '').trim(), context: '' });
          }

          return {
            url: location.href,
            title: document.title,
            text: (document.body?.innerText || document.documentElement?.innerText || '').slice(
              0,
              35000,
            ),
            images: imgs,
            videos: vids,
          };
        },
      });
      if (res?.result) {
        const r = res.result as {
          url: string;
          title: string;
          text: string;
          images: PageImageRef[];
          videos: PageVideoRef[];
        };
        return { url: r.url, title: r.title, text: r.text, images: r.images ?? [], videos: r.videos ?? [] };
      }
    } catch {
      // ignore
    }
  }

  return { url, title, text, images, videos };
}

