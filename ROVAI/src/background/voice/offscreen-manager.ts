const OFFSCREEN_PATH = 'src/voice/offscreen/offscreen.html';

export async function hasOffscreenDocument(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.offscreen) return false;
  if ('hasDocument' in chrome.offscreen && typeof chrome.offscreen.hasDocument === 'function') {
    return await chrome.offscreen.hasDocument();
  }
  // Fallback check matching clients
  if (typeof self !== 'undefined' && 'clients' in self) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const clients = await (self as any).clients.matchAll();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return clients.some((c: any) => c.url && c.url.includes(OFFSCREEN_PATH));
  }
  return false;
}

export async function ensureOffscreenDocument(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.offscreen) return;
  const exists = await hasOffscreenDocument();
  if (exists) return;

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [
      chrome.offscreen.Reason.USER_MEDIA,
      chrome.offscreen.Reason.AUDIO_PLAYBACK,
    ],
    justification: 'Speech recognition and text-to-speech audio playback for ROVAI Voice',
  });
}

export async function closeOffscreenDocument(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.offscreen) return;
  const exists = await hasOffscreenDocument();
  if (exists) {
    await chrome.offscreen.closeDocument();
  }
}
