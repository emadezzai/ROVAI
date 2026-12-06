// Page element serializer — produces a structured DOM tree the LLM can reason
// about (BASE, BODY, BUTTON, INPUT, ...).
//
// Hidden / script / style / noscript / svg-without-aria-label are filtered.

export type ElementType =
  | 'BASE' | 'BODY' | 'BUTTON' | 'DATALIST' | 'DELETE' | 'FORM' | 'HEAD'
  | 'HIDDEN' | 'HISTORY' | 'HTML' | 'IFRAME' | 'INPUT' | 'INTERACTIVE' | 'LABEL'
  | 'LINK' | 'MAIN' | 'META' | 'OPEN' | 'OPTGROUP' | 'OPTION' | 'OPTIONS' | 'PATCH'
  | 'PENDING' | 'POST' | 'SCRIPT' | 'SELECT' | 'SKIPPED' | 'SOURCE' | 'STYLE'
  | 'TEXTAREA' | 'TRACE' | 'UNKNOWN' | 'VIEWPORT' | 'YAML';

export interface PageElement {
  type: ElementType;
  tag: string;
  id?: string;
  className?: string;
  role?: string;
  ariaLabel?: string;
  text?: string;
  href?: string;
  rect?: { x: number; y: number; w: number; h: number };
  children?: PageElement[];
  attributes?: Record<string, string>;
  inViewport: boolean;
  interactive: boolean;
  frameIndex?: number;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK', 'HEAD']);
const INTERACTIVE_TAGS = new Set(['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT']);

function typeFor(el: Element): ElementType {
  const tag = el.tagName;
  if (tag === 'A') return 'LINK';
  if (tag === 'IMG' || tag === 'SVG') return 'INTERACTIVE';
  if ((INTERACTIVE_TAGS as Set<string>).has(tag)) return tag as ElementType;
  if (tag === 'FORM') return 'FORM';
  if (tag === 'IFRAME') return 'IFRAME';
  if (tag === 'MAIN') return 'MAIN';
  if (tag === 'LABEL') return 'LABEL';
  if (tag === 'DATALIST' || tag === 'OPTGROUP' || tag === 'OPTION') return tag as ElementType;
  if (tag === 'BODY') return 'BODY';
  if (tag === 'HTML') return 'HTML';
  return 'UNKNOWN';
}

function isInteractive(el: Element): boolean {
  if ((INTERACTIVE_TAGS as Set<string>).has(el.tagName)) return true;
  const role = el.getAttribute('role');
  if (role && /button|link|menuitem|checkbox|radio|tab|switch/i.test(role)) return true;
  if (el.hasAttribute('onclick')) return true;
  const tabindex = el.getAttribute('tabindex');
  if (tabindex && Number(tabindex) >= 0) return true;
  if ((el as HTMLElement).isContentEditable) return true;
  return false;
}

function inViewport(rect: DOMRect): boolean {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom >= 0 &&
    rect.right >= 0 &&
    rect.top <= (window.innerHeight || 0) &&
    rect.left <= (window.innerWidth || 0)
  );
}

function trimText(s: string | null | undefined, max = 200): string | undefined {
  if (!s) return undefined;
  const t = s.replace(/\s+/g, ' ').trim();
  if (!t) return undefined;
  return t.length > max ? t.slice(0, max) + '…' : t;
}

function serializeNode(el: Element, depth: number, maxDepth: number): PageElement | null {
  const id = el.id || '';
  const cls = typeof el.className === 'string' ? el.className : '';
  if (
    id.startsWith('cc-') ||
    id.startsWith('rovai') ||
    cls.includes('cc-') ||
    cls.includes('rovai')
  ) {
    return null;
  }

  const tag = el.tagName;
  if ((SKIP_TAGS as Set<string>).has(tag)) {
    // Allow <svg> only if it has aria-label
    if (tag === 'SVG' && !el.getAttribute('aria-label')) return null;
    if (tag === 'SVG') {
      // include anyway
    } else {
      return null;
    }
  }

  const rect = el.getBoundingClientRect();
  const node: PageElement = {
    type: typeFor(el),
    tag,
    inViewport: inViewport(rect),
    interactive: isInteractive(el),
  };

  if (el.id) node.id = el.id;
  const className = el.getAttribute('class');
  if (className) node.className = className;
  const role = el.getAttribute('role');
  if (role) node.role = role;
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) node.ariaLabel = ariaLabel;
  const rawText = (el.textContent ?? '').trim();
  // Don't leak script/style content through the trimmed text field.
  const hasScriptLeak = /window\.__|<script|<style/i.test(rawText);
  const text = trimText(rawText);
  if (text && !hasScriptLeak) node.text = text;
  const href = el.getAttribute('href');
  if (href) node.href = href;
  if (rect.width > 0 && rect.height > 0) {
    node.rect = { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
  }

  if (depth < maxDepth) {
    const kids: PageElement[] = [];
    for (const child of Array.from(el.children)) {
      const c = serializeNode(child, depth + 1, maxDepth);
      if (c) kids.push(c);
    }
    if (kids.length > 0) node.children = kids;
  }

  return node;
}

export interface SerializeOptions {
  maxDepth?: number;
  root?: Element;
}

export function serializePage(options: SerializeOptions = {}): PageElement {
  const root = options.root ?? document.body ?? document.documentElement;
  const maxDepth = options.maxDepth ?? 12;
  const out = serializeNode(root, 0, maxDepth);
  if (!out) {
    return {
      type: 'UNKNOWN',
      tag: root.tagName,
      inViewport: false,
      interactive: false,
    };
  }
  return out;
}

export interface PageImage {
  src: string; // absolute URL
  alt: string;
  context: string; // nearby caption / heading / text, to help the model place it
}

const ICONISH = /\b(icon|logo|avatar|spinner|badge|emoji|sprite|favicon|pixel|beacon)\b/i;
const UNWANTED_IMG_CONTAINER =
  '#related, ytd-compact-video-renderer, .ytd-compact-video-renderer, ytd-rich-item-renderer, ' +
  '.ytd-rich-item-renderer, ytd-thumbnail, .ytd-thumbnail, [class*="thumbnail" i], ytd-video-preview, ' +
  '.ytd-video-preview, ytd-reel-item-renderer, .ytd-reel-item-renderer, ytd-channel-name, #avatar, ' +
  'yt-img-shadow, .yt-img-shadow, [class*="recommendation" i], [class*="related-video" i], ' +
  '[class*="suggested" i], [id*="secondary" i]';

/**
 * Collects the *content* images already on the page (figures, screenshots,
 * diagrams) — not a screenshot of the screen. The model embeds the relevant
 * ones inline with a [[img:N]] token when it explains the page.
 */
export function collectPageImages(root: ParentNode = document, max = 14): PageImage[] {
  const out: PageImage[] = [];
  const seen = new Set<string>();
  let nodes: Element[] = [];
  try {
    nodes = Array.from(root.querySelectorAll('img'));
  } catch {
    return out;
  }

  for (const el of nodes) {
    if (out.length >= max) break;
    const img = el as HTMLImageElement;

    // Skip thumbnails/images in sidebar recommendations, previews, or avatars
    if (img.closest(UNWANTED_IMG_CONTAINER)) continue;

    let src =
      img.currentSrc ||
      img.src ||
      img.getAttribute('data-src') ||
      img.getAttribute('data-original') ||
      '';
    if (!src) continue;
    try {
      src = new URL(src, location.href).href;
    } catch {
      continue;
    }
    if (!/^https?:/i.test(src) || seen.has(src)) continue;

    const rect = img.getBoundingClientRect();
    const w = img.naturalWidth || rect.width || 0;
    const h = img.naturalHeight || rect.height || 0;
    if ((w && w < 100) || (h && h < 60)) continue; // icons, spacers, tracking pixels

    const alt = (img.getAttribute('alt') || '').trim();
    const cls = img.getAttribute('class') || '';
    if (ICONISH.test(`${alt} ${cls}`)) continue;

    const fig = img.closest('figure');
    let context = fig?.querySelector('figcaption')?.textContent?.replace(/\s+/g, ' ').trim() || '';
    if (!context) {
      let node: Element | null = img.closest('p, li, td, section, article, div, main');
      let hops = 0;
      while (node && !context && hops < 6) {
        const prev = node.previousElementSibling;
        if (prev && /^H[1-6]$/.test(prev.tagName)) {
          context = (prev.textContent || '').replace(/\s+/g, ' ').trim();
        }
        if (!context) {
          const t = (node.textContent || '').replace(/\s+/g, ' ').trim();
          if (t.length > 25) context = t;
        }
        node = node.parentElement;
        hops++;
      }
    }

    seen.add(src);
    out.push({ src, alt, context: context.slice(0, 200) });
  }
  return out;
}

export interface PageVideo {
  kind: 'video' | 'youtube' | 'vimeo';
  src: string; // best playable URL (file URL, or embed URL for youtube/vimeo)
  poster: string;
  title: string;
  context: string;
}

function toEmbedUrl(rawSrc: string): { kind: PageVideo['kind']; src: string } | null {
  let u: URL;
  try {
    u = new URL(rawSrc, location.href);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, '');
  if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'm.youtube.com') {
    const id = u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : u.searchParams.get('v');
    if (id) return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}` };
  }
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1);
    if (id) return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}` };
  }
  if (host === 'player.vimeo.com' || host === 'vimeo.com') {
    const id = u.pathname.split('/').filter(Boolean).pop();
    if (id && /^\d+$/.test(id)) return { kind: 'vimeo', src: `https://player.vimeo.com/video/${id}` };
  }
  return null;
}

/** Playable media on the page: <video> elements + YouTube / Vimeo embeds. */
export function collectPageVideos(root: ParentNode = document, max = 6): PageVideo[] {
  const out: PageVideo[] = [];
  const seen = new Set<string>();

  const nearbyText = (el: Element): string => {
    const fig = el.closest('figure');
    let ctx = fig?.querySelector('figcaption')?.textContent?.replace(/\s+/g, ' ').trim() || '';
    if (!ctx) {
      const p = el.closest('p, li, section, article, div, main');
      const prev = p?.previousElementSibling;
      if (prev && /^H[1-6]$/.test(prev.tagName)) {
        ctx = (prev.textContent || '').replace(/\s+/g, ' ').trim();
      }
      if (!ctx && p) ctx = (p.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return ctx.slice(0, 200);
  };

  try {
    for (const el of Array.from(root.querySelectorAll('video'))) {
      if (out.length >= max) break;
      const v = el as HTMLVideoElement;
      let src = v.currentSrc || v.src || v.querySelector('source')?.getAttribute('src') || '';
      if (!src) continue;
      try {
        src = new URL(src, location.href).href;
      } catch {
        continue;
      }
      if (!/^https?:/i.test(src) || seen.has(src)) continue; // blob:/MSE can't replay here
      seen.add(src);
      let poster = v.getAttribute('poster') || '';
      if (poster) {
        try {
          poster = new URL(poster, location.href).href;
        } catch {
          poster = '';
        }
      }
      out.push({
        kind: 'video',
        src,
        poster,
        title: (v.getAttribute('title') || v.getAttribute('aria-label') || '').trim(),
        context: nearbyText(v),
      });
    }

    for (const el of Array.from(root.querySelectorAll('iframe'))) {
      if (out.length >= max) break;
      const embed = toEmbedUrl((el as HTMLIFrameElement).src || el.getAttribute('src') || '');
      if (!embed || seen.has(embed.src)) continue;
      seen.add(embed.src);
      out.push({
        kind: embed.kind,
        src: embed.src,
        poster: '',
        title: (el.getAttribute('title') || '').trim(),
        context: nearbyText(el),
      });
    }
  } catch {
    /* ignore */
  }
  return out;
}

export interface PageContent {
  url: string;
  title: string;
  innerText: string;
  structured: PageElement;
  images: PageImage[];
  videos: PageVideo[];
  jsonLd?: unknown[];
}

/** Structured data already in the page — Article/Product/Event schema. */
export function extractJsonLd(doc: Document): unknown[] {
  const out: unknown[] = [];
  for (const el of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      out.push(JSON.parse(el.textContent ?? ''));
    } catch {
      /* malformed block */
    }
  }
  return out;
}

export function getContent(): PageContent {
  const doc: Document = document;
  // Prefer innerText when available (real browsers), fall back to textContent
  // (jsdom does not implement innerText fully).
  const bodyEl = doc.body ?? doc.documentElement;
  const innerText =
    typeof (bodyEl as HTMLElement).innerText === 'string'
      ? (bodyEl as HTMLElement).innerText
      : (bodyEl.textContent ?? '');
  const jsonLd = extractJsonLd(doc);
  return {
    url: location.href,
    title: doc.title,
    innerText: innerText.slice(0, 50_000),
    structured: serializePage({ root: bodyEl, maxDepth: 12 }),
    images: collectPageImages(doc),
    videos: collectPageVideos(doc),
    ...(jsonLd.length ? { jsonLd } : {}),
  };
}
