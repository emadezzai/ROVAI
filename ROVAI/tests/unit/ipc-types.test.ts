import { MSG, MSG_COUNT } from '../../src/shared/ipc/types';

describe('MSG registry', () => {
  it('exports at least 125 message types (RE target)', () => {
    expect(MSG_COUNT).toBeGreaterThanOrEqual(125);
  });

  it('has no duplicate values', () => {
    const vals = Object.values(MSG);
    expect(new Set(vals).size).toBe(vals.length);
  });

  it('every message type is UPPER_SNAKE_CASE', () => {
    const re = /^[A-Z][A-Z0-9_]*$/;
    for (const [k, v] of Object.entries(MSG)) {
      expect(v, `MSG.${k} = "${v}"`).toMatch(re);
      expect(k, `key "${k}"`).toMatch(re);
    }
  });

  it('contains the foundational types used by this extension', () => {
    const required = [
      'PING', 'PONG', 'ACK', 'ERROR',
      'SIDECAR_READY', 'SIDECAR_OPEN', 'SIDECAR_CLOSE',
      'CHAT_SEND', 'CHAT_CHUNK', 'CHAT_DONE', 'CHAT_ERROR', 'CHAT_ABORT',
      'USER_ASK', 'USER_CANCEL', 'ASSISTANT_TOKEN', 'ASSISTANT_DONE',
      'USER_SELECTION_CAPTURED', 'START_OVERLAY', 'STOP_OVERLAY',
      'START_BLOCKING', 'STOP_BLOCKING',
      'CALL_TOOL', 'GET_CONTENT', 'SCREENSHOT_REGION',
      'INLINE_OPEN', 'INLINE_CLOSE', 'INLINE_ASK', 'INLINE_RESULT',
      'STORAGE_GET', 'STORAGE_SET', 'STORAGE_DELETE',
    ];
    for (const t of required) {
      expect(MSG).toHaveProperty(t);
    }
  });
});
