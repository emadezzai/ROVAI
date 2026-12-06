import type { AccessibilityNode } from './types';

export interface PageStructureOptions {
  maxDepth?: number;
  includeHidden?: boolean;
}

export interface DomNodeSnapshot {
  tag: string;
  id?: string;
  className?: string;
  text?: string;
  interactive: boolean;
  rect: { x: number; y: number; width: number; height: number };
  children?: DomNodeSnapshot[];
}

export function serializeDomNode(el: Element, depth = 0, maxDepth = 12): DomNodeSnapshot | null {
  if (depth > maxDepth) return null;

  const rect = el.getBoundingClientRect();
  const children: DomNodeSnapshot[] = [];

  for (let i = 0; i < el.children.length; i++) {
    const child = serializeDomNode(el.children[i], depth + 1, maxDepth);
    if (child) children.push(child);
  }

  const isInteractive =
    /button|input|textarea|select|a/i.test(el.tagName) ||
    el.hasAttribute('onclick') ||
    el.getAttribute('role') === 'button';

  return {
    tag: el.tagName.toLowerCase(),
    id: el.id || undefined,
    className: el.className || undefined,
    text: el.textContent?.trim().slice(0, 100) || undefined,
    interactive: isInteractive,
    rect: {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    },
    children: children.length > 0 ? children : undefined,
  };
}

export async function getPageStructure(
  tabId: number,
  options: PageStructureOptions = {},
): Promise<DomNodeSnapshot | null> {
  const maxDepth = options.maxDepth ?? 12;

  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
    if (typeof document !== 'undefined') {
      return serializeDomNode(document.body || document.documentElement, 0, maxDepth);
    }
    return null;
  }

  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (depthLimit: number) => {
        function walk(el: Element, depth: number): DomNodeSnapshot | null {
          if (depth > depthLimit) return null;
          const rect = el.getBoundingClientRect();
          const children: DomNodeSnapshot[] = [];
          for (let i = 0; i < el.children.length; i++) {
            const c = walk(el.children[i], depth + 1);
            if (c) children.push(c);
          }
          const isInteractive =
            /button|input|textarea|select|a/i.test(el.tagName) ||
            el.hasAttribute('onclick') ||
            el.getAttribute('role') === 'button';

          return {
            tag: el.tagName.toLowerCase(),
            id: el.id || undefined,
            className: el.className || undefined,
            text: el.textContent?.trim().slice(0, 100) || undefined,
            interactive: isInteractive,
            rect: {
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height,
            },
            children: children.length > 0 ? children : undefined,
          };
        }
        return walk(document.body || document.documentElement, 0);
      },
      args: [maxDepth],
    });

    return result?.result || null;
  } catch {
    return null;
  }
}

export async function getDomSnapshot(tabId: number): Promise<unknown> {
  return await getPageStructure(tabId);
}

export async function getAccessibilityTree(tabId: number): Promise<AccessibilityNode[]> {
  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
    return [];
  }
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const els = Array.from(
          document.querySelectorAll('a, button, input, textarea, select, h1, h2, h3, [role]'),
        ).slice(0, 300);
        return els.map((el, i) => ({
          role: el.getAttribute('role') || el.tagName.toLowerCase(),
          name:
            el.getAttribute('aria-label') ||
            (el as HTMLElement).innerText?.replace(/\s+/g, ' ').trim().slice(0, 100) ||
            '',
          value: (el as HTMLInputElement).value || undefined,
          nodeId: String(i + 1),
        }));
      },
    });
    return (res?.result as AccessibilityNode[] | undefined) || [];
  } catch {
    return [];
  }
}
