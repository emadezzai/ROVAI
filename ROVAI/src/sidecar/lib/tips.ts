// Dismissible tips shown on the empty state.
// Shown only on the empty state; dismissal persists in chrome.storage.local.

export interface Tip {
  id: string;
  en: string;
  ar: string;
}

export const TIPS: Tip[] = [
  {
    id: 'tip-select-text',
    en: 'Select any text on the page, then ask — the selection is attached as context.',
    ar: 'ظلّل أي نص في الصفحة واسأل — التحديد بيتضاف كسياق تلقائيًا.',
  },
  {
    id: 'tip-slash',
    en: 'Type / in the composer to pick a skill like /summarize or /translate.',
    ar: 'اكتب / في صندوق الكتابة عشان تختار مهارة زي /summarize أو /translate.',
  },
  {
    id: 'tip-agent',
    en: 'Start a message with /agent to have the browser do the task for you.',
    ar: 'ابدأ رسالتك بـ /agent عشان المتصفح ينفذ المهمة عنك.',
  },
  {
    id: 'tip-context-menu',
    en: 'Right-click any page or selected text → "Ask ROVAI".',
    ar: 'كليك يمين على أي صفحة أو نص محدد → "Ask ROVAI".',
  },
  {
    id: 'tip-voice',
    en: 'Tap the mic in the composer to dictate instead of typing.',
    ar: 'دوس على المايك في صندوق الكتابة عشان تملي صوتيًا بدل الكتابة.',
  },
];

const STORE_KEY = 'dismissedTips';

export async function getDismissedTips(): Promise<string[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  try {
    const res = await chrome.storage.local.get(STORE_KEY);
    return (res[STORE_KEY] as string[] | undefined) ?? [];
  } catch {
    return [];
  }
}

export async function dismissTip(id: string): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  try {
    const dismissed = await getDismissedTips();
    if (!dismissed.includes(id)) {
      await chrome.storage.local.set({ [STORE_KEY]: [...dismissed, id] });
    }
  } catch {
    /* ignore */
  }
}

/** First undismissed tip — null when all are dismissed. */
export function nextTip(dismissed: string[]): Tip | null {
  const done = new Set(dismissed);
  return TIPS.find((t) => !done.has(t.id)) ?? null;
}
