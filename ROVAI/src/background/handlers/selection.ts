import { createScopedLogger } from '../../shared/logger';
import { broadcast } from '../state';
import { MSG } from '../../shared/ipc/types';

const log = createScopedLogger('handlers/selection');

export async function handle(
  msg: { type: string; payload?: unknown; selection?: unknown },
  _sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  log.debug(`selection ${msg.type}`, msg.payload);
  if (msg.type === MSG.USER_SELECTION_CAPTURED) {
    broadcast('sidecar', msg);
  }
  return { ok: true, echoedType: msg.type, payload: msg.payload };
}
