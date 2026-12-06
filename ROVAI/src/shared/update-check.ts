// Explicit update check via chrome.runtime.requestUpdateCheck.
// Only meaningful for Web-Store-hosted installs; unpacked/dev installs get
// 'no_update' or an error — we surface whatever Chrome reports.

export interface UpdateStatus {
  status: 'update_available' | 'no_update' | 'throttled' | 'error';
  version?: string;
  detail?: string;
}

export async function checkForUpdate(): Promise<UpdateStatus> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.requestUpdateCheck) {
    return { status: 'error', detail: 'requestUpdateCheck unavailable (dev install?)' };
  }
  try {
    const res = await chrome.runtime.requestUpdateCheck();
    return {
      status: res.status as UpdateStatus['status'],
      version: res.version,
    };
  } catch (err) {
    return { status: 'error', detail: err instanceof Error ? err.message : String(err) };
  }
}
