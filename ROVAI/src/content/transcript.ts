// Transcript helper — when a video page exposes a transcript/captions panel,
// inject an "اشرح من الترانسكربت" button that sends the transcript text to the
// sidecar as selection context with an explain prompt.

import { showPageToast } from './page-toast';
import { getYouTubeVideoId } from '../shared/yt-chapters';

const BTN_ID = 'cc-transcript-btn';
// Keep the full lesson transcript for exhaustive explanation. This covers very
// long courses while staying within MiniMax-M3 context and session storage.
const MAX_CHARS = 1_000_000;

// Containers that hold a YouTube transcript.
const TRANSCRIPT_SELECTORS = [
  'ytd-transcript-renderer',
  'ytd-transcript-segment-renderer',
  'ytd-transcript-body-renderer',
  'ytd-engagement-panel-section-list-renderer[target-id*="transcript" i]',
];

// One transcript line across YouTube's two panel generations (the A/B variant
// PAmodern_transcript_view renders <transcript-segment-view-model>).
const SEGMENT_BLOCKS = 'ytd-transcript-segment-renderer, transcript-segment-view-model';

const TRANSCRIPT_MIN_CHARS = 200;

function visibleText(el: Element): string {
  // jsdom has no innerText; textContent is the fallback.
  const t = (el as HTMLElement).innerText;
  return (t !== undefined ? t : (el.textContent ?? '')).trim();
}

function isTranscriptish(el: Element): boolean {
  const text = visibleText(el);
  if (text.length < TRANSCRIPT_MIN_CHARS) return false;
  // Transcripts are lists of short timed lines or paragraphs — require a few
  // line breaks so we don't grab a sidebar that merely mentions the word.
  const breaks = text.split('\n').filter((l) => l.trim().length > 0).length;
  const blocks = el.querySelectorAll(SEGMENT_BLOCKS).length;
  return breaks >= 3 || blocks >= 3;
}

export function findTranscriptRoot(): Element | null {
  for (const sel of TRANSCRIPT_SELECTORS) {
    const matches = document.querySelectorAll(sel);
    for (const el of matches) {
      if (isTranscriptish(el)) return el;
    }
  }
  // Modern YouTube transcript view: segments are <transcript-segment-view-model>
  // rows whose ancestors may carry no transcript-ish class/id at all, so anchor
  // the root on the segments' own panel/container instead.
  const vm = document.querySelectorAll('transcript-segment-view-model');
  if (vm.length >= 3) {
    const container =
      vm[0].closest('ytd-engagement-panel-section-list-renderer') ??
      vm[0].parentElement;
    if (container) return container;
  }
  return null;
}

export interface TranscriptSegment {
  /** Seconds from video start, or null when the segment has no timestamp. */
  time: number | null;
  text: string;
}

// "0:30", "1:02:15", "12:34 min" — leading or standalone timestamp.
// YouTube renders timestamps in Arabic-Indic digits (٠:٣٠) on Arabic locales,
// so normalize them to ASCII before matching (\d doesn't see them).
const AR_INDIC_DIGITS = /[٠-٩۰-۹]/g;
const AR_INDIC_BASE = '٠'.charCodeAt(0); // U+0660
const EXT_AR_INDIC_BASE = '۰'.charCodeAt(0); // U+06F0

function normalizeDigits(s: string): string {
  return s.replace(AR_INDIC_DIGITS, (ch) => {
    const code = ch.charCodeAt(0);
    const d = code - (code >= EXT_AR_INDIC_BASE ? EXT_AR_INDIC_BASE : AR_INDIC_BASE);
    return d >= 0 && d <= 9 ? String(d) : ch;
  });
}

const TIME_RE = /(?:(\d{1,2}):)?(\d{1,2}):(\d{2})/;

function parseTime(raw: string): number | null {
  const m = normalizeDigits(raw).match(TIME_RE);
  if (!m) return null;
  const hours = m[1] ? parseInt(m[1], 10) : 0;
  const mins = parseInt(m[2], 10);
  const secs = parseInt(m[3], 10);
  const total = hours * 3600 + mins * 60 + secs;
  return Number.isFinite(total) ? total : null;
}

/** Timestamp attached to a segment — own text, a child timestamp, or data attr. */
function segmentTime(el: Element): number | null {
  const attr =
    el.getAttribute('data-start') ??
    el.getAttribute('data-time') ??
    el.getAttribute('start');
  if (attr) {
    const n = parseFloat(attr);
    if (Number.isFinite(n)) return n;
  }
  // Timestamp badge inside the segment (YouTube/LinkedIn put the time in a
  // button or dedicated span).
  const badge = el.querySelector('[class*="time" i], [class*="stamp" i], button');
  if (badge) {
    const t = parseTime(visibleText(badge));
    if (t != null) return t;
  }
  // Leading "0:30 some text" in the segment's own text.
  return parseTime(visibleText(el).slice(0, 12));
}

/** Transcript as timestamped segments. Exported for tests. */
export function extractTranscriptSegments(root: Element): TranscriptSegment[] {
  const blocks = root.querySelectorAll(SEGMENT_BLOCKS);
  const segments: TranscriptSegment[] = [];
  for (const b of blocks) {
    const text = visibleText(b).replace(/\s+/g, ' ');
    if (!text) continue;
    segments.push({ time: segmentTime(b), text });
  }
  if (segments.length < 3) {
    return [{ time: null, text: visibleText(root) }];
  }
  return segments;
}

export function extractTranscript(root: Element): string {
  return extractTranscriptSegments(root)
    .map((s) => s.text)
    .join('\n')
    .slice(0, MAX_CHARS);
}

const EXCLUDED_VIDEO_CONTAINERS =
  'ytd-video-preview, ytd-inline-preview-renderer, ytd-thumbnail, ytd-miniplayer, #inline-preview-player, ' +
  '[class*="preview" i], [class*="thumbnail" i], [class*="miniplayer" i], [aria-hidden="true"]';

export interface ChapterMarker {
  time: number;
  title: string;
}

/** Payload for the "اشرح الفيديو كامل" chapters button (feature 006). */
export interface VideoStudyPayload {
  /** Stable identity from ?v=/shorts/youtu.be — session matching key (D-15). */
  videoId: string;
  videoTitle: string;
  videoUrl: string;
  chapters: ChapterMarker[];
  ts: number;
}

/** Extract chapters from YouTube macro markers or timestamped description lines. */
export function extractChapters(): ChapterMarker[] {
  const chapters: ChapterMarker[] = [];
  try {
    const markerEls = document.querySelectorAll(
      'ytd-macro-markers-list-item-renderer, ytd-chapter-renderer, [class*="chapter-item" i]',
    );
    for (const el of markerEls) {
      const timeEl = el.querySelector('[class*="time" i], #time, [id*="time" i]');
      const titleEl = el.querySelector('#details h4, #details, [class*="title" i]');
      const rawTime = timeEl ? visibleText(timeEl) : '';
      const t = parseTime(rawTime);
      const title = titleEl ? visibleText(titleEl) : '';
      if (t != null && title) {
        chapters.push({ time: t, title });
      }
    }

    if (chapters.length === 0) {
      const descEl = document.querySelector(
        '#description, ytd-text-inline-expander, [class*="video-description" i]',
      );
      if (descEl) {
        const text = visibleText(descEl);
        const lines = text.split('\n');
        for (const line of lines) {
          const m = line.match(/(?:(\d{1,2}):)?(\d{1,2}):(\d{2})/);
          if (m) {
            const t = parseTime(m[0]);
            const title = line.replace(m[0], '').trim().replace(/^[-–—:]\s*/, '');
            if (t != null && title.length > 2) {
              chapters.push({ time: t, title: title.slice(0, 100) });
            }
          }
        }
      }
    }
  } catch {
    /* ignore DOM errors */
  }
  return chapters;
}

/**
 * Locate the genuine main video player, strictly excluding sidebar thumbnail
 * hover previews, inline miniplayers, and ads.
 */
export function findMainVideo(): HTMLVideoElement | null {
  // 1. YouTube specific: the primary video in #movie_player
  const ytCandidates = Array.from(
    document.querySelectorAll<HTMLVideoElement>(
      '#movie_player video.html5-main-video, #movie_player video, ytd-watch-flexy #player video, video.html5-main-video',
    ),
  );
  for (const v of ytCandidates) {
    if (v.closest(EXCLUDED_VIDEO_CONTAINERS)) continue;
    const rect = v.getBoundingClientRect();
    if (rect.width >= 100 && rect.height >= 80 && isFinite(v.duration) && v.duration > 0) {
      return v;
    }
  }

  // 2. Generic video fallback: filter out thumbnail previews and small ads
  const allVideos = Array.from(document.querySelectorAll<HTMLVideoElement>('video'));
  const valid = allVideos.filter((v) => {
    if (v.closest(EXCLUDED_VIDEO_CONTAINERS)) return false;
    const rect = v.getBoundingClientRect();
    return rect.width >= 160 && rect.height >= 120 && isFinite(v.duration) && v.duration > 0;
  });

  if (valid.length === 1) return valid[0];
  if (valid.length > 1) {
    valid.sort((a, b) => {
      const playingA = !a.paused && !a.ended;
      const playingB = !b.paused && !b.ended;
      if (playingA !== playingB) return playingA ? -1 : 1;
      const areaA = a.getBoundingClientRect().width * a.getBoundingClientRect().height;
      const areaB = b.getBoundingClientRect().width * b.getBoundingClientRect().height;
      return areaB - areaA;
    });
    return valid[0];
  }

  const fallback = allVideos.find((v) => !v.closest(EXCLUDED_VIDEO_CONTAINERS));
  return fallback ?? allVideos[0] ?? null;
}

export function pageHasVideo(): boolean {
  return Boolean(findMainVideo() || document.querySelector('video'));
}

function buildButton(): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.id = BTN_ID;
  btn.type = 'button';
  btn.textContent = 'اشرح الدرس';
  btn.title = 'اشرح الدرس بالكامل من الترانسكربت';
  btn.setAttribute(
    'style',
    'display:inline-flex;align-items:center;gap:6px;margin:6px 0;padding:6px 14px;' +
      'font:600 13px system-ui;border:0;border-radius:8px;cursor:pointer;' +
      'background:#FF4F01;color:#fff;box-shadow:0 2px 6px rgba(255,79,1,0.3);',
  );
  return btn;
}

export function buildTranscriptExplanationPrompt(): string {
  return (
    'ده الترانسكربت الكامل للفيديو بالترتيب. اشرح محتوى الفيديو شرحًا مباشرًا، مبهجًا، ملونًا، ومشجعًا على القراءة وشاملًا لكل المعلومات، وليس تلخيصًا.\n\n' +
    '🎯 قواعد الشرح وأسلوب العرض الإلزامي:\n' +
    '1. غطّي كل معلومة وجملة وفكرة اتقالت في الترانسكربت، بنفس ترتيب ظهورها؛ ممنوع حذف أي معلومة بحجة أنها تفصيلية أو مكررة. الشمولية تعني إيراد كل الحقائق والأفكار بالكامل ولكن بأسلوب تعليمي ذكي وممتع.\n' +
    '2. 🚫 ممنوع الرغي والحشو الإنشائي والكلام المكرر: ادخل في صلب المعلومة فوراً! لا تبدأ الفقرات بعبارات سردية رغاية مثل "المحاضرة بدأت كلامها من النقطة دي..." أو "السبب المنطقي ورا ده..." أو "بناءً على معيار كذا ذكر إن...". اشرح المفهوم أو المعلومة نفسها مباشرة وبكل وضوح.\n' +
    '3. ليس تلخيصًا: لا تستبدل الشرح بملخص مخل ولا تحذف تفاصيل، وحوّل كل جزء إلى شرح واضح ومباشر يحافظ على المعنى الكامل وبدون تطويل إنشائي ممل.\n' +
    '4. لو المتحدث عرّف مصطلحًا أو ذكر مثالًا أو خطوة أو تحذيرًا أو كودًا، اشرح هذا التعريف والمثال والخطوة والتحذير والكود كلًّا على حدة بوضوح.\n' +
    '5. تنسيق بشري أنيق، ملون، مبهج ومشجع على القراءة:\n' +
    '   - استخدم عناوين جذابة وواضحة تبدأ بإيموجيز معبرة (مثل ## 💡 الفكرة الجوهرية، ## 🔑 أهم النقاط، ## 🛠️ التطبيق العملي).\n' +
    '   - اكتب بأسلوب تعليمي مشوق ينساب بسلاسة؛ استخدم فقرات قصيرة مركّزة وقوائم نقطية ذكية وجداول أنيقة عند المقارنة.\n' +
    '   - ممنوع استخدام صناديق أوبسيديان callouts المشتتة (> [!info] أو > [!tip]) التي تقطع تسلسل القراءة؛ اجعل الشرح نصاً مقالياً مرتباً ونظيفاً ومريحاً للعين.\n' +
    '   - ميّز الكلمات والمصطلحات الجوهرية بالخط العريض **bold**، والمصطلحات الإنجليزية بين `code`.\n' +
    '6. حافظ على ترتيب الترانسكربت. لا تضف معلومات من خارج الفيديو، ولو جزء غير واضح أو ناقص صرّح بذلك.\n\n' +
    'في النهاية لا تكتب ملخصًا بديلًا؛ اكتب فقط ملاحظات قصيرة عن أي جزء تعذر شرحه بسبب نقص في الترانسكربت.'
  );
}

function runExplain(root: Element): void {
  runExplainSegments(extractTranscriptSegments(root));
}

function runExplainSegments(segments: TranscriptSegment[]): void {
    // A content script orphaned by an extension reload still renders the button
    // but its chrome.runtime is dead — every sendMessage would fail silently.
    if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
      showPageToast('الإكستنشن اتحدّث — اعمل reload للصفحة عشان الزرار يشتغل');
      return;
    }

    const text = segments.map((s) => s.text).join('\n').slice(0, MAX_CHARS);
    if (!text) return;
    const selection = { text, url: location.href, title: document.title };

    // sidePanel.open() needs the freshest user gesture — fire it before the
    // async work below.
    const openPromise: Promise<boolean> = (async () => {
      try {
        const res = (await chrome.runtime.sendMessage({ type: 'ROVAI_OPEN_SIDECAR' })) as
          | { opened?: boolean }
          | undefined;
        return res?.opened !== false;
      } catch {
        return false;
      }
    })();

    void (async () => {
      const prompt = buildTranscriptExplanationPrompt();

      try {
        // Persist first: if the panel isn't open yet, it reads these on mount.
        const ts = Date.now();
        chrome.storage?.session
          ?.set({
            currentSelection: selection,
            pendingPrompt: { prompt, ts, promptLabel: 'البرومبت: اشرح الدرس من الترانسكربت' },
          })
          .catch(() => {});
        // Panel already open? CONTEXT_ASK lands immediately on its listener.
        // `ts` dedupes this against the storage-replay path in the sidecar.
        setTimeout(() => {
          try {
            chrome.runtime
              .sendMessage({
                type: 'CONTEXT_ASK',
                payload: { prompt, selection, ts, promptLabel: 'البرومبت: اشرح الدرس من الترانسكربت' },
              })
              .catch(() => {});
          } catch {
            /* runtime unavailable */
          }
        }, 800);

        // If the gesture didn't reach the SW the panel stayed closed — the
        // stored pendingPrompt still runs when the user opens it manually.
        const opened = await openPromise;
        if (!opened) {
          showPageToast('الشرح جاهز — اضغط على أيقونة الإكستنشن في شريط الأدوات عشان يبدأ', 7000);
        }
      } catch {
        /* runtime unavailable */
      }
    })();
}

function attachButton(root: Element): void {
  if (document.getElementById(BTN_ID)) return;
  const btn = buildButton();
  btn.addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    runExplain(root);
  });

  // Insert at the top of the transcript container.
  root.insertBefore(btn, root.firstChild);
}

// ─── In-player explain button (YouTube only) ────────────────────────────────
// Injects a small "اشرح الدرس" button into YouTube's player control bar.
const PLAYER_BTN_ID = 'cc-player-explain-btn';

const YT_PILL_STYLE =
  'display:inline-flex;align-items:center;gap:4px;height:36px;margin:0 4px;padding:0 10px;' +
  'font:500 12.5px Roboto,system-ui,sans-serif;border:0;border-radius:18px;cursor:pointer;' +
  'background:rgba(255,255,255,0.92);color:#0f0f0f;align-self:center;white-space:nowrap;';

function buildPlayerButton(youtube = false): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.id = PLAYER_BTN_ID;
  btn.type = 'button';
  btn.textContent = 'اشرح الدرس';
  btn.title = 'اشرح الدرس بالكامل من الترانسكربت';
  btn.setAttribute(
    'style',
    youtube
      ? YT_PILL_STYLE
      : 'display:inline-flex;align-items:center;gap:4px;margin:0 6px;padding:4px 10px;' +
          'font:600 12px system-ui;border:0;border-radius:6px;cursor:pointer;' +
          'background:#FF4F01;color:#fff;align-self:center;',
  );
  return btn;
}

/** Locate the "Transcript"/"Show transcript" toggle on the page — YouTube
 *  keeps it as a "Show transcript" button inside the description card. */
export function findTranscriptTab(): HTMLElement | null {
  // YouTube: the dedicated "Show transcript" button in the description card.
  const ytBtn = document.querySelector<HTMLElement>(
    'ytd-video-description-transcript-section-renderer button, ' +
      'ytd-video-description-transcript-section-renderer yt-button-shape button, ' +
      '[class*="transcript" i] button[aria-label*="transcript" i], ' +
      'button[aria-label*="transcript" i], button[aria-label*="النص" i]',
  );
  if (ytBtn) return ytBtn;

  const candidates = document.querySelectorAll<HTMLElement>(
    'button, [role="tab"], a, li, tp-yt-paper-button, ytd-button-renderer',
  );
  for (const el of candidates) {
    const label = (el.textContent ?? '').trim().toLowerCase();
    if (label.length > 60) continue;
    // \b is ASCII-only and never matches after Arabic letters — use a
    // whitespace/end boundary so "النص" and "الترانسكربت" labels work.
    if (/^(transcript|النص التفاعلي|الترانسكربت|النص)(?=\s|$)/.test(label)) return el;
    if (/show transcript|عرض النص|عرض الترانسكربت|اظهار النص|إظهار النص/i.test(label)) return el;
    const aria = el.getAttribute('aria-label') ?? '';
    if (/transcript|النص|الترانسكربت/i.test(aria)) return el;
    const testId = el.getAttribute('data-test-id') ?? '';
    if (/transcript/i.test(testId)) return el;
  }
  return null;
}

// ─── YouTube caption tracks (language-agnostic) ──────────────────────────────
// The rendered transcript panel is fragile — its labels/timestamps change with
// the UI locale (Arabic pages were reported as "no transcript"). Every YouTube
// watch HTML embeds `captionTracks` in ytInitialPlayerResponse with a ready
// timedtext baseUrl, so fetch the page HTML and pull the captions directly.
const YT_HOST_RE = /(^|\.)youtube(-nocookie)?\.com$/;

interface YtCaptionTrack {
  baseUrl?: string;
  languageCode?: string;
  kind?: string; // 'asr' = auto-generated
}

/** Extract the captionTracks array out of embedded player-response JSON. */
export function captionTracksFromHtml(html: string): YtCaptionTrack[] | null {
  const key = '"captionTracks":';
  const i = html.indexOf(key);
  if (i === -1) return null;
  let j = i + key.length;
  while (html[j] === ' ' || html[j] === '\n') j++;
  if (html[j] !== '[') return null;
  // Balanced-bracket scan honoring strings and escapes — the array ends at its
  // matching ']' regardless of nested objects inside.
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let k = j; k < html.length; k++) {
    const c = html[k];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(html.slice(j, k + 1)) as unknown;
          return Array.isArray(parsed) ? (parsed as YtCaptionTrack[]) : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** Exported for tests: prefer Arabic manual > Arabic asr > any manual > first. */
export function pickCaptionTrack(tracks: YtCaptionTrack[]): YtCaptionTrack | null {
  const usable = tracks.filter((t) => typeof t.baseUrl === 'string' && t.baseUrl.length > 0);
  if (!usable.length) return null;
  return (
    usable.find((t) => (t.languageCode ?? '').startsWith('ar') && t.kind !== 'asr') ??
    usable.find((t) => (t.languageCode ?? '').startsWith('ar')) ??
    usable.find((t) => t.kind !== 'asr') ??
    usable[0]
  );
}

/** Parse YouTube timedtext fmt=json3 into segments. Exported for tests. */
export function segmentsFromJson3(body: {
  events?: Array<{ tStartMs?: number; segs?: Array<{ utf8?: string }> }>;
}): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [];
  for (const ev of body.events ?? []) {
    const text = (ev.segs ?? [])
      .map((s) => s.utf8 ?? '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    segments.push({
      time: typeof ev.tStartMs === 'number' ? ev.tStartMs / 1000 : null,
      text,
    });
  }
  return segments;
}

/** Fetch the video's transcript straight from YouTube's timedtext endpoint.
 *  Same-origin fetch from the content script — no panel opening needed. */
export async function fetchYouTubeTranscript(): Promise<TranscriptSegment[] | null> {
  if (!YT_HOST_RE.test(location.hostname)) return null;
  try {
    const page = await fetch(location.href, { credentials: 'include' });
    if (!page.ok) return null;
    const tracks = captionTracksFromHtml(await page.text());
    const track = tracks ? pickCaptionTrack(tracks) : null;
    if (!track?.baseUrl) return null;
    const res = await fetch(`${track.baseUrl}&fmt=json3`, { credentials: 'include' });
    if (!res.ok) return null;
    const body = (await res.json()) as Parameters<typeof segmentsFromJson3>[0];
    const segments = segmentsFromJson3(body);
    return segments.length ? segments : null;
  } catch {
    return null;
  }
}

const TRANSCRIPT_OPEN_TIMEOUT_MS = 8_000;

/** Ensure the transcript is in the DOM: if missing, open whatever the page
 *  needs — e.g. YouTube's "...more" description then its "Show transcript"
 *  button — and poll until the site renders it. */
export async function ensureTranscriptRoot(): Promise<Element | null> {
  const existing = findTranscriptRoot();
  if (existing) return existing;

  let tab = findTranscriptTab();
  if (!tab) {
    // YouTube hides "Show transcript" inside the collapsed description —
    // expand it first, then look again.
    const expander = document.querySelector<HTMLElement>(
      '#description-inline-expander #expand, tp-yt-paper-button#expand, ' +
        '#description [class*="expand" i], #description-inline-expander yt-attributed-string, ' +
        '#description-inline-expander',
    );
    if (expander) {
      expander.click();
      await new Promise((r) => setTimeout(r, 600));
      tab = findTranscriptTab();
    }
  }
  if (!tab) return null;
  tab.click();
  const deadline = Date.now() + TRANSCRIPT_OPEN_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 250));
    const root = findTranscriptRoot();
    if (root) return root;
  }
  return null;
}

export function attachPlayerButton(): void {
  if (document.getElementById(PLAYER_BTN_ID)) return;

  // YouTube: mount inside the right-hand controls cluster (before fullscreen),
  // so the button lives on the player frame itself — no transcript panel needed.
  const ytRight = document.querySelector('.ytp-right-controls');
  if (!ytRight) return;
  const btn = buildPlayerButton(true);
  wirePlayerButton(btn);
  ytRight.insertBefore(btn, ytRight.firstChild);
}

function wirePlayerButton(btn: HTMLButtonElement): void {
  btn.addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    e.stopPropagation();
    void (async () => {
      const prev = btn.textContent;
      btn.textContent = '…';
      // If a transcript is already rendered (user opened the panel), read it
      // straight from the DOM — free and immune to timedtext throttling. Next,
      // on YouTube, captionTracks come from the watch HTML (localized-UI-proof);
      // YouTube sometimes answers timedtext with an empty body, so a rendered
      // panel remains the final fallback via ensureTranscriptRoot().
      const openRoot = findTranscriptRoot();
      let segments = openRoot ? extractTranscriptSegments(openRoot) : null;
      if (!segments) segments = await fetchYouTubeTranscript();
      if (!segments) {
        const root = await ensureTranscriptRoot();
        segments = root ? extractTranscriptSegments(root) : null;
      }
      btn.textContent = prev;
      if (!segments) {
        showPageToast('مش لاقي الترانسكربت في الصفحة دي — جرب على درس فيه Transcript', 6000);
        return;
      }
      runExplainSegments(segments);
    })();
  });
}

// ─── Feature 006: "اشرح الفيديو كامل" button for chaptered YouTube videos ────
// Mounts a second pill next to "اشرح الدرس" inside .ytp-right-controls, but
// only when the current video actually exposes ≥2 chapters (D-02, D-13).
const CHAPTERS_BTN_ID = 'cc-chapters-explain-btn';

export function isYouTubeHost(hostname = location.hostname): boolean {
  return YT_HOST_RE.test(hostname);
}

function buildChaptersButton(): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.id = CHAPTERS_BTN_ID;
  btn.type = 'button';
  btn.textContent = 'اشرح الفيديو كامل';
  btn.title = 'اشرح الفيديو فصل فصل من الترانسكربت';
  btn.setAttribute('style', YT_PILL_STYLE);
  return btn;
}

function wireChaptersButton(btn: HTMLButtonElement): void {
  btn.addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    e.stopPropagation();
    void (async () => {
      if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
        showPageToast('الإكستنشن اتحدّث — اعمل reload للصفحة عشان الزرار يشتغل');
        return;
      }
      // Recompute at click time — YouTube SPA may have navigated since mount.
      const videoId = getYouTubeVideoId(location.href);
      const chapters = extractChapters();
      if (!videoId || chapters.length < 2) {
        showPageToast('الفيديو ده مش متقسم فصول — استخدم «اشرح الدرس»', 5000);
        return;
      }
      const payload: VideoStudyPayload = {
        videoId,
        videoTitle: document.title.replace(/ - YouTube$/, '').trim() || document.title,
        videoUrl: location.href,
        chapters,
        ts: Date.now(),
      };

      // sidePanel.open() needs the live user gesture — fire before async work.
      const openPromise: Promise<boolean> = (async () => {
        try {
          const res = (await chrome.runtime.sendMessage({ type: 'ROVAI_OPEN_SIDECAR' })) as
            | { opened?: boolean }
            | undefined;
          return res?.opened !== false;
        } catch {
          return false;
        }
      })();

      const prev = btn.textContent;
      btn.textContent = '…';
      try {
        // chrome.storage.session is not exposed to content scripts — the SW
        // stages pendingVideoStudy when it receives STUDY_VIDEO.
        const fire = () => {
          try {
            chrome.runtime.sendMessage({ type: 'STUDY_VIDEO', payload }).catch(() => {});
          } catch {
            /* dead context */
          }
        };
        setTimeout(fire, 600);
        setTimeout(() => {
          fire();
          btn.textContent = prev;
        }, 1300);
        const opened = await openPromise;
        if (!opened) {
          showPageToast('الشرح جاهز — اضغط على أيقونة الإكستنشن في شريط الأدوات عشان يبدأ', 7000);
        }
      } catch {
        btn.textContent = prev;
      }
    })();
  });
}

/** Mount/remove the chapters button. Called from initTranscriptHelper's scan
 *  — MutationObserver fires constantly on YouTube, so the chapter DOM read is
 *  bounded: once per video change plus a 2s recheck while the button is absent
 *  (chapters lazy-load with the description). */
let chaptersBtnVideoId: string | null = null;
let chaptersCheckedAt = 0;
const CHAPTERS_RECHECK_MS = 2000;

export function syncChaptersButton(host = location.hostname, url = location.href): void {
  const videoId = isYouTubeHost(host) ? getYouTubeVideoId(url) : null;
  if (!videoId) {
    document.getElementById(CHAPTERS_BTN_ID)?.remove();
    chaptersBtnVideoId = null;
    return;
  }
  if (videoId !== chaptersBtnVideoId) {
    chaptersBtnVideoId = videoId;
    chaptersCheckedAt = 0;
    document.getElementById(CHAPTERS_BTN_ID)?.remove();
  }
  if (document.getElementById(CHAPTERS_BTN_ID)) return;
  if (Date.now() - chaptersCheckedAt < CHAPTERS_RECHECK_MS) return;
  chaptersCheckedAt = Date.now();

  const bar = document.querySelector('.ytp-right-controls');
  if (!bar || extractChapters().length < 2) return;

  const btn = buildChaptersButton();
  wireChaptersButton(btn);
  const playerBtn = document.getElementById(PLAYER_BTN_ID);
  if (playerBtn && playerBtn.parentElement === bar) {
    bar.insertBefore(btn, playerBtn.nextSibling);
  } else {
    bar.insertBefore(btn, bar.firstChild);
  }
}

export function initTranscriptHelper(host = location.hostname): () => void {
  if (!isYouTubeHost(host)) return () => {};
  let disposed = false;

  const scan = () => {
    if (disposed) return;
    if (!pageHasVideo()) return;
    attachPlayerButton();
    syncChaptersButton(host);
    if (document.getElementById(BTN_ID)) return;
    const root = findTranscriptRoot();
    if (root) attachButton(root);
  };

  scan();
  const observer = new MutationObserver(() => scan());
  observer.observe(document.body ?? document.documentElement, {
    childList: true,
    subtree: true,
  });

  return () => {
    disposed = true;
    observer.disconnect();
    document.getElementById(BTN_ID)?.remove();
    document.getElementById(PLAYER_BTN_ID)?.remove();
    document.getElementById(CHAPTERS_BTN_ID)?.remove();
  };
}
