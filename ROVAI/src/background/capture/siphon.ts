// Exploit-layer extraction — three cheap tricks for cleaner page context:
//   1. Hydration siphon: MAIN-world executeScript reads framework data blobs
//      (__NEXT_DATA__, __INITIAL_STATE__, …) that DOM scraping can't see.
//   2. JSON-LD: structured article/product data already in the page.
//   3. Print-media skip: CDP forces @media print so ads/paywalls/navs drop out.
//
// Every step is best-effort and falls back to plain DOM text when it fails.

export interface SiphonResult {
  hydration?: Record<string, unknown>;
  jsonLd?: unknown[];
}

// Injected into the page's MAIN world — must be fully self-contained
// (chrome.scripting serializes the function source, closures don't survive).
export function siphonMainWorldFn(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const w = window as unknown as Record<string, unknown>;
  for (const key of [
    '__NEXT_DATA__',
    '__INITIAL_STATE__',
    '__APOLLO_STATE__',
    '__NUXT__',
    '__PRELOADED_STATE__',
    '__INITIAL_DATA__',
    '__APP_DATA__',
  ]) {
    try {
      const v = w[key];
      if (v && typeof v === 'object') {
        // Cap each blob — hydration state can be megabytes.
        const s = JSON.stringify(v);
        out[key] = s.length > 20_000 ? s.slice(0, 20_000) : v;
      }
    } catch {
      /* unparsable / getter threw */
    }
  }
  return out;
}

/** MAIN-world hydration globals. Returns {} when nothing is found. */
export async function siphonHydration(tabId: number): Promise<Record<string, unknown>> {
  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) return {};
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: siphonMainWorldFn,
    });
    const result = res?.result as Record<string, unknown> | undefined;
    return result && Object.keys(result).length ? result : {};
  } catch {
    return {};
  }
}

/** JSON-LD blocks — readable from ISOLATED world too, but kept here so the
 * SW can pull them in one shot alongside the hydration siphon. */
export function extractJsonLdFromDoc(doc: Document): unknown[] {
  const out: unknown[] = [];
  for (const el of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const parsed = JSON.parse(el.textContent ?? '');
      out.push(parsed);
    } catch {
      /* malformed block */
    }
  }
  return out;
}

/** Extract clean article/main text via scripting (no chrome.debugger banner!). */
export async function printMediaText(tabId: number, maxChars = 50_000): Promise<string | null> {
  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) return null;
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const root = document.querySelector('article, main, [role="main"]') || document.body;
        if (!root) return '';
        const clone = root.cloneNode(true) as HTMLElement;
        clone
          .querySelectorAll('script, style, noscript, nav, footer, aside, [aria-hidden="true"]')
          .forEach((n) => n.remove());
        return (clone.innerText || clone.textContent || '').trim();
      },
    });
    const text = res?.result;
    return typeof text === 'string' && text.trim().length > 200 ? text.slice(0, maxChars) : null;
  } catch {
    return null;
  }
}
