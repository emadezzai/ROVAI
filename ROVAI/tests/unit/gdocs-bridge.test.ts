import { describe, it, expect, beforeEach, vi } from 'vitest';
import { docsGetSelection, docsWriteText, isGoogleDocsPage } from '../../src/content/gdocs-bridge';

// Toggleable fake of the main-world shim.
let shimOn = false;
let shimSelection = '';
let shimWriteOk = true;
window.addEventListener('message', (event) => {
  if (!shimOn) return;
  const msg = event.data as { __rovaiDocs?: boolean; id?: string; op?: string };
  if (!msg?.__rovaiDocs || !msg.id || !msg.op) return;
  const result = msg.op === 'getSelection' ? shimSelection : shimWriteOk;
  window.postMessage({ __rovaiDocs: true, reply: true, id: msg.id, ok: true, result }, '*');
});

describe('gdocs bridge', () => {
  beforeEach(() => {
    shimOn = true;
    shimSelection = '';
    shimWriteOk = true;
  });

  it('isGoogleDocsPage reflects the URL', () => {
    expect(isGoogleDocsPage()).toBe(false); // jsdom location is localhost
  });

  it('docsGetSelection round-trips through postMessage', async () => {
    shimSelection = 'selected text';
    expect(await docsGetSelection()).toBe('selected text');
  });

  it('docsWriteText returns the shim result', async () => {
    expect(await docsWriteText('hello')).toBe(true);
    shimWriteOk = false;
    expect(await docsWriteText('hello')).toBe(false);
  });

  it('times out cleanly when no shim is installed', async () => {
    shimOn = false;
    vi.useFakeTimers();
    try {
      const p = docsGetSelection();
      const assertion = expect(p).resolves.toBeNull();
      await vi.advanceTimersByTimeAsync(4000);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });
});
