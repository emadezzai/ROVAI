import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { classifySender, gateMessage, CONTENT_ALLOWLIST } from '../../src/shared/ipc/trust';
import { MSG_CATEGORIES } from '../../src/shared/ipc/types';

const EXT_ID = 'abcdefghijklmnop';

describe('007 shared/ipc/trust', () => {
  it('classifies extension pages and extension iframes as extension, and web/foreign senders as content', () => {
    expect(
      classifySender(
        { id: EXT_ID, url: `chrome-extension://${EXT_ID}/src/sidecar/index.html` } as chrome.runtime.MessageSender,
        EXT_ID,
      ),
    ).toBe('extension');

    // Extension iframe inside a web tab has sender.tab set, but sender.url is chrome-extension://
    expect(
      classifySender(
        {
          id: EXT_ID,
          url: `chrome-extension://${EXT_ID}/src/overlay/index.html`,
          tab: { id: 5 } as chrome.tabs.Tab,
        } as chrome.runtime.MessageSender,
        EXT_ID,
      ),
    ).toBe('extension');

    // Content script on a web page
    expect(
      classifySender(
        {
          id: EXT_ID,
          url: 'https://example.com/article',
          tab: { id: 5 } as chrome.tabs.Tab,
        } as chrome.runtime.MessageSender,
        EXT_ID,
      ),
    ).toBe('content');

    // Foreign extension id
    expect(
      classifySender(
        {
          id: 'other-ext-id',
          url: `chrome-extension://other-ext-id/index.html`,
        } as chrome.runtime.MessageSender,
        EXT_ID,
      ),
    ).toBe('content');
  });

  it('denies every non-allowlisted message type from content and allows them from extension', () => {
    const extSender = {
      id: EXT_ID,
      url: `chrome-extension://${EXT_ID}/src/sidecar/index.html`,
    } as chrome.runtime.MessageSender;
    const contentSender = {
      id: EXT_ID,
      url: 'https://evil.example/',
      tab: { id: 1 } as chrome.tabs.Tab,
    } as chrome.runtime.MessageSender;

    for (const types of Object.values(MSG_CATEGORIES)) {
      for (const type of types) {
        const extGate = gateMessage({ type, payload: {} }, extSender, EXT_ID);
        expect(extGate.ok).toBe(true);

        if (!(type in CONTENT_ALLOWLIST)) {
          const contentGate = gateMessage({ type, payload: {} }, contentSender, EXT_ID);
          expect(contentGate).toEqual({
            ok: false,
            code: 'forbidden',
            message: 'forbidden',
          });
        }
      }
    }
  });

  it('validates allowlisted payloads from content with zod and rejects malformed payloads', () => {
    const contentSender = {
      id: EXT_ID,
      url: 'https://example.com/',
      tab: { id: 2 } as chrome.tabs.Tab,
    } as chrome.runtime.MessageSender;

    const okSel = gateMessage(
      {
        type: 'USER_SELECTION_CAPTURED',
        payload: { selection: { text: 'selected text', url: 'https://example.com' } },
      },
      contentSender,
      EXT_ID,
    );
    expect(okSel.ok).toBe(true);

    const oversizedSel = gateMessage(
      {
        type: 'USER_SELECTION_CAPTURED',
        payload: { selection: { text: 'x'.repeat(25_000) } },
      },
      contentSender,
      EXT_ID,
    );
    expect(oversizedSel.ok).toBe(false);
    if (!oversizedSel.ok) expect(oversizedSel.code).toBe('invalid-payload');

    const badPause = gateMessage(
      { type: 'BROWSER_TASK_PAUSE_RESUME', payload: { isPaused: 'yes' } },
      contentSender,
      EXT_ID,
    );
    expect(badPause.ok).toBe(false);
    if (!badPause.ok) expect(badPause.code).toBe('invalid-payload');

    const badScreenshot = gateMessage(
      { type: 'SCREENSHOT_REGION', payload: { rect: { x: -1, y: 0, width: 10, height: 10 } } },
      contentSender,
      EXT_ID,
    );
    expect(badScreenshot.ok).toBe(false);
    if (!badScreenshot.ok) expect(badScreenshot.code).toBe('invalid-payload');
  });

  it('passes allowlisted payloads through unchanged so fields outside the security schema are not stripped', () => {
    const contentSender = { id: 'x', url: 'https://example.com/' } as chrome.runtime.MessageSender;
    const payload = {
      videoId: 'livech123',
      videoTitle: 'Test Lecture',
      videoUrl: 'https://www.youtube.com/watch?v=livech123',
      chapters: [{ title: 'a', time: 0 }],
    };
    const res = gateMessage({ type: 'STUDY_VIDEO', payload }, contentSender, EXT_ID);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.msg.payload).toEqual(payload);
  });
});

describe('007 content allowlist covers every message the page-side code sends', () => {
  it('has an allowlist entry for each sendMessage type used by content/ and inline/', () => {
    const roots = ['src/content', 'src/inline'];
    const sent = new Set<string>();
    for (const root of roots) {
      for (const file of walk(join(process.cwd(), root))) {
        const src = readFileSync(file, 'utf8');
        for (const call of src.matchAll(/sendMessage\(/g)) {
          const window = src.slice(call.index!, call.index! + 240);
          const type = window.match(/type:\s*(?:MSG\.)?['"]?([A-Z_]{4,})['"]?/);
          if (type) sent.add(type[1]);
        }
      }
    }
    const missing = [...sent].filter((t) => !(t in CONTENT_ALLOWLIST) && t !== 'UNKNOWN');
    expect(missing).toEqual([]);
  });
});

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}
