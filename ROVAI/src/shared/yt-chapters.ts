// Feature 006: pure helpers for YouTube chaptered-video explain.
// Slices a video's timed transcript into per-chapter texts (local work — the
// transcript is fetched once, R-01) and extracts a stable video ID for
// session identity (D-15).

import type { ChapterMarker, TranscriptSegment } from './types/study';

const MAX_SLICE_CHARS = 1_000_000; // same cap as transcript.ts MAX_CHARS

const YT_HOST_RE = /(^|\.)youtube(-nocookie)?\.com$/i;

/** Stable video identity from watch/shorts/youtu.be URLs (D-15). */
export function getYouTubeVideoId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return id || null;
    }
    if (!YT_HOST_RE.test(host)) return null;
    const shorts = u.pathname.match(/^\/shorts\/([^/?#]+)/);
    if (shorts) return shorts[1];
    const embed = u.pathname.match(/^\/embed\/([^/?#]+)/);
    if (embed) return embed[1];
    return u.searchParams.get('v');
  } catch {
    return null;
  }
}

export interface ChapterSlice {
  chapter: ChapterMarker;
  /** Joined transcript text for this chapter, or null when its range has no
   *  segments (R-04 → the chapter is marked skipped, D-07). */
  text: string | null;
}

/**
 * Assign every segment to a chapter by its timestamp.
 * - Chapters are sorted ascending and de-duplicated on equal times.
 * - Segments before the first chapter merge INTO the first chapter (D-08);
 *   segments after the last chapter merge into it (R-02).
 * - A segment with `time === null` stays with the chapter currently in
 *   progress (or chapter 0 when nothing was seen yet — also covering the
 *   "all segments untimed" D-03 signal: everything lands in slice 0).
 */
export function sliceTranscriptByChapters(
  segments: TranscriptSegment[],
  chapters: ChapterMarker[],
): ChapterSlice[] {
  const sorted = [...chapters]
    .filter((c) => c && typeof c.time === 'number' && c.title)
    .sort((a, b) => a.time - b.time)
    .filter((c, i, arr) => i === 0 || c.time !== arr[i - 1].time);
  const buckets: string[][] = sorted.map(() => []);
  if (sorted.length === 0) return [];

  let idx = 0;
  for (const seg of segments) {
    const t = seg.time;
    if (t != null) {
      while (idx + 1 < sorted.length && t >= sorted[idx + 1].time) idx++;
    }
    const text = (seg.text ?? '').trim();
    if (text) buckets[idx].push(text);
  }

  return sorted.map((chapter, i) => {
    const joined = buckets[i].join('\n').slice(0, MAX_SLICE_CHARS).trim();
    return { chapter, text: joined.length > 0 ? joined : null };
  });
}
