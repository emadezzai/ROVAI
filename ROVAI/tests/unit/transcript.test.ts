// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  findTranscriptRoot,
  extractTranscript,
  extractChapters,
  pageHasVideo,
  buildTranscriptExplanationPrompt,
  captionTracksFromHtml,
  pickCaptionTrack,
  segmentsFromJson3,
} from '../../src/content/transcript';
import { findTranscriptTab } from '../../src/content/transcript';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('transcript detection (YouTube only)', () => {
  it('ignores generic non-YouTube transcript containers', () => {
    document.body.innerHTML = `
      <video src="x.mp4"></video>
      <div class="video-transcript">
        <p>line one of the transcript</p>
        <p>line two of the transcript</p>
        <p>line three continues the explanation for a while so we have enough text</p>
        <p>line four keeps going with more transcript content here</p>
        <p>line five wraps it up with a final thought on the subject</p>
      </div>`;
    expect(pageHasVideo()).toBe(true);
    expect(findTranscriptRoot()).toBeNull();
  });

  it('finds YouTube modern transcript view (transcript-segment-view-model rows)', () => {
    document.body.innerHTML = `
      <ytd-engagement-panel-section-list-renderer target-id="PAmodern_transcript_view">
        <transcript-segment-view-model>
          <div class="ytwTranscriptSegmentViewModelTimestamp">0:00</div>
          <span class="ytAttributedStringHost">أهلاً بيكم في الدرس الأول من الكورس</span>
        </transcript-segment-view-model>
        <transcript-segment-view-model>
          <div class="ytwTranscriptSegmentViewModelTimestamp">0:06</div>
          <span class="ytAttributedStringHost">النهاردة هنتكلم عن هندسة البرمجيات</span>
        </transcript-segment-view-model>
        <transcript-segment-view-model>
          <div class="ytwTranscriptSegmentViewModelTimestamp">0:13</div>
          <span class="ytAttributedStringHost">وإزاي تبني سيستم يعيش ويتطور</span>
        </transcript-segment-view-model>
      </ytd-engagement-panel-section-list-renderer>`;
    const root = findTranscriptRoot();
    expect(root).not.toBeNull();
    const text = extractTranscript(root!);
    expect(text).toContain('أهلاً بيكم');
    expect(text).toContain('وإزاي تبني سيستم');
  });

  it('ignores containers that only mention "transcript" without content', () => {
    document.body.innerHTML = `
      <video src="x.mp4"></video>
      <div class="transcript-toggle">Show transcript</div>`;
    expect(findTranscriptRoot()).toBeNull();
  });
});

describe('YouTube caption tracks (language-agnostic transcript)', () => {
  const TRACKS_HTML = `
    <script>var ytInitialPlayerResponse = {"captions":{"playerCaptionsTracklistRenderer":{
      "captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=x&lang=en","languageCode":"en","kind":"asr"},
        {"baseUrl":"https://www.youtube.com/api/timedtext?v=x&lang=ar","languageCode":"ar"}],
      "audioTracks":[],"translationLanguages":[{"languageCode":"en","languageName":"English"}]
    }}}</script>`;

  it('extracts captionTracks from embedded player response', () => {
    const tracks = captionTracksFromHtml(TRACKS_HTML);
    expect(tracks).not.toBeNull();
    expect(tracks).toHaveLength(2);
    expect(tracks![1].languageCode).toBe('ar');
    expect(tracks![1].baseUrl).toContain('lang=ar');
  });

  it('returns null when no captionTracks exist', () => {
    expect(captionTracksFromHtml('<html><body>no player</body></html>')).toBeNull();
    expect(captionTracksFromHtml('"captionTracks":123')).toBeNull();
    expect(captionTracksFromHtml('"captionTracks":[')).toBeNull();
  });

  it('prefers an Arabic track over English/auto-generated ones', () => {
    const tracks = captionTracksFromHtml(TRACKS_HTML)!;
    const pick = pickCaptionTrack(tracks)!;
    expect(pick.languageCode).toBe('ar');
  });

  it('parses json3 timedtext into segments (Arabic text kept)', () => {
    const segments = segmentsFromJson3({
      events: [
        { tStartMs: 0, segs: [{ utf8: 'أهلاً بيكم في الدرس' }, { utf8: ' الأول' }] },
        { tStartMs: 30400, segs: [{ utf8: 'النهاردة هنتكلم عن البرمجة' }] },
        { segs: [{ utf8: '\n' }] },
      ],
    });
    expect(segments).toHaveLength(2);
    expect(segments[0].text).toBe('أهلاً بيكم في الدرس الأول');
    expect(segments[1].time).toBeCloseTo(30.4);
  });
});

describe('Arabic transcript UI', () => {
  it('finds a transcript tab labelled in Arabic', () => {
    document.body.innerHTML = `
      <nav>
        <button>نظرة عامة</button>
        <button>النص</button>
      </nav>`;
    expect(findTranscriptTab()?.textContent).toBe('النص');
  });

  it('finds an Arabic "show transcript" button', () => {
    document.body.innerHTML = `<button>عرض النص</button>`;
    expect(findTranscriptTab()?.textContent).toBe('عرض النص');
  });

  it('parses chapters with Arabic-Indic digits', () => {
    document.body.innerHTML = `
      <ytd-macro-markers-list-item-renderer>
        <div id="time">١٢:٣٠</div>
        <div id="details"><h4>مقدمة الدرس</h4></div>
      </ytd-macro-markers-list-item-renderer>`;
    const chapters = extractChapters();
    expect(chapters.length).toBeGreaterThan(0);
    expect(chapters[0].time).toBe(12 * 60 + 30);
    expect(chapters[0].title).toBe('مقدمة الدرس');
  });
});

describe('exhaustive explanation prompt', () => {
  it('requires direct, ordered coverage instead of summarization', () => {
    const prompt = buildTranscriptExplanationPrompt();
    expect(prompt).toContain('الترانسكربت الكامل');
    expect(prompt).toContain('غطّي كل معلومة وجملة وفكرة');
    expect(prompt).toContain('ممنوع حذف أي معلومة');
    expect(prompt).toContain('ليس تلخيصًا');
    expect(prompt).not.toContain('لخص أهم النقط');
    expect(prompt).not.toContain('[[img:N]]');
  });
});

describe('findMainVideo', () => {
  it('selects YouTube main video player and ignores thumbnail previews', async () => {
    const { findMainVideo } = await import('../../src/content/transcript');
    document.body.innerHTML = `
      <div class="ytd-video-preview">
        <video id="preview-vid" src="preview.mp4"></video>
      </div>
      <div id="movie_player">
        <video class="video-stream html5-main-video" id="main-vid" src="main.mp4"></video>
      </div>
    `;
    const mainVid = document.getElementById('main-vid') as HTMLVideoElement;
    Object.defineProperty(mainVid, 'duration', { value: 600, configurable: true });
    mainVid.getBoundingClientRect = () => ({
      width: 854,
      height: 480,
      top: 100,
      left: 100,
      right: 954,
      bottom: 580,
      x: 100,
      y: 100,
      toJSON: () => {},
    });

    const previewVid = document.getElementById('preview-vid') as HTMLVideoElement;
    Object.defineProperty(previewVid, 'duration', { value: 10, configurable: true });
    previewVid.getBoundingClientRect = () => ({
      width: 320,
      height: 180,
      top: 600,
      left: 100,
      right: 420,
      bottom: 780,
      x: 100,
      y: 600,
      toJSON: () => {},
    });

    const selected = findMainVideo();
    expect(selected).toBe(mainVid);
    expect(selected?.id).toBe('main-vid');
  });
});
