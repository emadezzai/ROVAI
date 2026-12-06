const SKIPPED_TAGS = new Set(['script', 'style', 'noscript', 'iframe', 'code', 'pre', 'svg', 'canvas']);

let lastTextNodes: Text[] = [];

export function extractTextNodes(): { texts: string[] } {
  lastTextNodes = [];
  const texts: string[] = [];

  if (!document.body) return { texts };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const tag = parent.tagName.toLowerCase();
      if (SKIPPED_TAGS.has(tag)) return NodeFilter.FILTER_REJECT;
      const text = node.textContent?.trim() || '';
      if (text.length < 2) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let current: Node | null;
  while ((current = walker.nextNode())) {
    const text = (current as Text).textContent || '';
    lastTextNodes.push(current as Text);
    texts.push(text);
  }

  return { texts };
}

export function applyTranslation(translations: string[]): { applied: number } {
  if (!Array.isArray(translations) || translations.length !== lastTextNodes.length) {
    return { applied: 0 };
  }

  let applied = 0;
  for (let i = 0; i < lastTextNodes.length; i++) {
    const node = lastTextNodes[i];
    if (node && node.parentElement) {
      node.textContent = translations[i];
      applied++;
    }
  }

  document.documentElement.setAttribute('dir', 'rtl');
  document.documentElement.setAttribute('lang', 'ar');
  if (document.body) document.body.setAttribute('dir', 'rtl');

  return { applied };
}
