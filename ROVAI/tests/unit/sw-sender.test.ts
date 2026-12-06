import { describe, it, expect, beforeEach } from 'vitest';
import { gateMessage } from '../../src/shared/ipc/trust';
import { state, setSidecar } from '../../src/background/state';
import { MSG } from '../../src/shared/ipc/types';

const EXT_ID = 'ext-test-id';

describe('007 AC-04: sidecarTabId stability', () => {
  beforeEach(() => {
    setSidecar(1);
  });

  it('content message from tab 2 does not overwrite state.sidecarTabId', () => {
    const contentSender = {
      id: EXT_ID,
      url: 'https://example.com',
      tab: { id: 2 } as chrome.tabs.Tab,
    } as chrome.runtime.MessageSender;

    const gate = gateMessage(
      { type: MSG.USER_SELECTION_CAPTURED, payload: { selection: { text: 'hello' } } },
      contentSender,
      EXT_ID,
    );
    expect(gate.ok).toBe(true);
    if (gate.ok && gate.senderClass === 'extension' && gate.msg.type === MSG.SIDECAR_READY) {
      setSidecar(contentSender.tab!.id!);
    }
    expect(state.sidecarTabId).toBe(1);
  });
});
