export * from '../shared/voice/ipc';

export async function sendVoiceMessage(type: string, payload?: unknown): Promise<unknown> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return;
  }
  return chrome.runtime.sendMessage({ type, payload });
}
