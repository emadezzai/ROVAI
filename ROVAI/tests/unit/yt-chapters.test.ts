import { describe, it, expect } from 'vitest';
import { getYouTubeVideoId, sliceTranscriptByChapters } from '../../src/shared/yt-chapters';
import type { ChapterMarker, TranscriptSegment } from '../../src/content/transcript';

const ch = (time: number, title: string): ChapterMarker => ({ time, title });
const seg = (time: number | null, text: string): TranscriptSegment => ({ time, text });

describe('getYouTubeVideoId', () => {
  it('extracts ?v= from a watch URL', () => {
    expect(getYouTubeVideoId('https://www.youtube.com/watch?v=abc123')).toBe('abc123');
    expect(getYouTubeVideoId('https://www.youtube.com/watch?v=abc123&t=120s')).toBe('abc123');
  });
  it('extracts from /shorts/ and youtu.be', () => {
    expect(getYouTubeVideoId('https://www.youtube.com/shorts/xyz9')).toBe('xyz9');
    expect(getYouTubeVideoId('https://youtu.be/xyz9?si=qq')).toBe('xyz9');
  });
  it('returns null for non-YouTube or id-less URLs', () => {
    expect(getYouTubeVideoId('https://vimeo.com/123')).toBeNull();
    expect(getYouTubeVideoId('https://www.youtube.com/feed/subscriptions')).toBeNull();
    expect(getYouTubeVideoId('not a url')).toBeNull();
  });
});

describe('sliceTranscriptByChapters', () => {
  const chapters = [ch(0, 'Intro'), ch(60, 'Deep dive'), ch(120, 'Wrap up')];

  it('slices segments on chapter boundaries', () => {
    const slices = sliceTranscriptByChapters(
      [seg(0, 'a'), seg(30, 'b'), seg(60, 'c'), seg(90, 'd'), seg(120, 'e')],
      chapters,
    );
    expect(slices.map((s) => s.chapter.title)).toEqual(['Intro', 'Deep dive', 'Wrap up']);
    expect(slices[0].text).toBe('a\nb');
    expect(slices[1].text).toBe('c\nd');
    expect(slices[2].text).toBe('e');
  });

  it('merges pre-first-chapter content into chapter 1 (D-08)', () => {
    const slices = sliceTranscriptByChapters(
      [seg(0, 'intro chatter'), seg(30, 'real content')],
      [ch(30, 'Start'), ch(60, 'End')],
    );
    expect(slices[0].text).toBe('intro chatter\nreal content');
  });

  it('merges post-last-chapter content into the last chapter (R-02)', () => {
    const slices = sliceTranscriptByChapters(
      [seg(0, 'a'), seg(200, 'trailing')],
      [ch(0, 'Only'), ch(60, 'Second')],
    );
    expect(slices[1].text).toBe('trailing');
  });

  it('marks an empty chapter text as null (R-04)', () => {
    const slices = sliceTranscriptByChapters(
      [seg(0, 'a'), seg(120, 'b')],
      chapters,
    );
    expect(slices[1].text).toBeNull();
    expect(slices[0].text).toBe('a');
    expect(slices[2].text).toBe('b');
  });

  it('sorts and de-dupes unordered/duplicate chapters', () => {
    const slices = sliceTranscriptByChapters(
      [seg(0, 'a'), seg(60, 'b')],
      [ch(60, 'B'), ch(0, 'A'), ch(60, 'B-dup')],
    );
    expect(slices.map((s) => s.chapter.title)).toEqual(['A', 'B']);
    expect(slices[0].text).toBe('a');
    expect(slices[1].text).toBe('b');
  });

  it('assigns untimed segments to the chapter in progress; all-untimed lands in slice 0 (D-03)', () => {
    const withNull = sliceTranscriptByChapters(
      [seg(0, 'a'), seg(null, 'loose'), seg(60, 'b')],
      [ch(0, 'A'), ch(60, 'B')],
    );
    expect(withNull[0].text).toBe('a\nloose');
    const allNull = sliceTranscriptByChapters([seg(null, 'x'), seg(null, 'y')], chapters);
    expect(allNull[0].text).toBe('x\ny');
    expect(allNull[1].text).toBeNull();
  });

  it('returns [] for no chapters', () => {
    expect(sliceTranscriptByChapters([seg(0, 'a')], [])).toEqual([]);
  });
});
