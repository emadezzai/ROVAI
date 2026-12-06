import { MSG } from '../../../shared/ipc/types';

export async function handleStudyVideo(payload: unknown): Promise<unknown> {
  if (payload && chrome.storage?.session) {
    try { await chrome.storage.session.set({ pendingVideoStudy: payload }); } catch {}
  }
  return { ok: true, type: MSG.STUDY_VIDEO };
}

export async function handleVideoTranscriptReq(payload: unknown): Promise<unknown> {
  const p = (payload ?? {}) as { tabId?: number };
  const tabId = typeof p.tabId === 'number' ? p.tabId : undefined;
  if (tabId == null) return { ok: false, error: 'missing tabId' };
  try {
    const res = (await chrome.tabs.sendMessage(tabId, { type: MSG.VIDEO_TRANSCRIPT_REQ, payload: {} })) as
      | { ok?: boolean; segments?: Array<{ time: number | null; text: string }> | null; reason?: string }
      | undefined;
    return { ok: res?.ok === true, segments: res?.segments ?? null, reason: res?.reason };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}
