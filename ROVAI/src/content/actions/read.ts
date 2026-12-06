// Read action — extracts page URL, title, plain text, and structured serialized DOM tree.

import { serializePage } from '../serialize';
import type { PageElement } from '../serialize';

export interface ReadArgs {
  frameIndex?: number;
}

export interface ReadContent {
  url: string;
  title: string;
  innerText: string;
  structured: PageElement;
}

export interface ReadResult {
  ok: true;
  content: ReadContent;
}

function docForFrame(frameIndex?: number): Document {
  if (!frameIndex || frameIndex === 0) return document;
  const iframes = document.querySelectorAll('iframe');
  const iframe = iframes[frameIndex - 1] as HTMLIFrameElement | undefined;
  try {
    return iframe?.contentDocument ?? document;
  } catch {
    return document;
  }
}

export async function read(args: ReadArgs = {}): Promise<ReadResult> {
  const doc = docForFrame(args.frameIndex);
  const root = doc.body ?? doc.documentElement;

  const rawText =
    typeof (root as HTMLElement).innerText === 'string' && (root as HTMLElement).innerText.length > 0
      ? (root as HTMLElement).innerText
      : (root.textContent ?? '');

  const structured = serializePage({
    root,
    maxDepth: 12,
  });

  return {
    ok: true,
    content: {
      url: doc.location?.href ?? location.href,
      title: doc.title ?? '',
      innerText: rawText.slice(0, 50_000),
      structured,
    },
  };
}
