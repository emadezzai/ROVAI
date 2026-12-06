// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  attachPlayerButton,
  findTranscriptTab,
  ensureTranscriptRoot,
  initTranscriptHelper,
} from '../../src/content/transcript';

const YT_PLAYER_BAR = `
  <video src="x.mp4"></video>
  <div class="ytp-right-controls">
    <button class="ytp-fullscreen-button"></button>
  </div>`;

const YT_TRANSCRIPT = `
  <ytd-engagement-panel-section-list-renderer target-id="PAmodern_transcript_view">
    <transcript-segment-view-model>
      <div class="ytwTranscriptSegmentViewModelTimestamp">0:00</div>
      <span class="ytAttributedStringHost">welcome to the course, today we cover the basics of programming</span>
    </transcript-segment-view-model>
    <transcript-segment-view-model>
      <div class="ytwTranscriptSegmentViewModelTimestamp">0:30</div>
      <span class="ytAttributedStringHost">a language is a set of instructions a computer understands well</span>
    </transcript-segment-view-model>
    <transcript-segment-view-model>
      <div class="ytwTranscriptSegmentViewModelTimestamp">0:55</div>
      <span class="ytAttributedStringHost">syntax rules define how those instructions are written down</span>
    </transcript-segment-view-model>
  </ytd-engagement-panel-section-list-renderer>`;

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('player explain button (YouTube only)', () => {
  it('inserts a labelled button into YouTube .ytp-right-controls', () => {
    document.body.innerHTML = YT_PLAYER_BAR;
    attachPlayerButton();
    const btn = document.getElementById('cc-player-explain-btn') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    expect(btn.textContent).toBe('اشرح الدرس');
    expect(btn.title).toContain('اشرح الدرس');
    const bar = document.querySelector('.ytp-right-controls')!;
    expect(bar.contains(btn)).toBe(true);
  });

  it('inserts only once even if called repeatedly', () => {
    document.body.innerHTML = YT_PLAYER_BAR;
    attachPlayerButton();
    attachPlayerButton();
    attachPlayerButton();
    expect(document.querySelectorAll('#cc-player-explain-btn')).toHaveLength(1);
  });

  it('does not inject into non-YouTube video.js control bars', () => {
    document.body.innerHTML = `
      <video src="x.mp4"></video>
      <div class="vjs-control-bar">
        <button class="vjs-play-control"></button>
        <button class="vjs-fullscreen-control"></button>
      </div>`;
    attachPlayerButton();
    expect(document.getElementById('cc-player-explain-btn')).toBeNull();
  });

  it('does nothing on non-YouTube hosts in initTranscriptHelper', () => {
    document.body.innerHTML = YT_PLAYER_BAR;
    const dispose = initTranscriptHelper('www.udemy.com');
    expect(document.getElementById('cc-player-explain-btn')).toBeNull();
    dispose();
  });

  it('init removes the player button on dispose for YouTube', () => {
    document.body.innerHTML = YT_PLAYER_BAR;
    const dispose = initTranscriptHelper('www.youtube.com');
    expect(document.getElementById('cc-player-explain-btn')).not.toBeNull();
    dispose();
    expect(document.getElementById('cc-player-explain-btn')).toBeNull();
  });
});

describe('auto-opening the transcript tab', () => {
  it('finds a Transcript tab by its label', () => {
    document.body.innerHTML = `
      <nav>
        <button>Overview</button>
        <button>Notebook</button>
        <button>Transcript</button>
      </nav>`;
    expect(findTranscriptTab()?.textContent).toBe('Transcript');
  });

  it('returns the existing YouTube root without touching the tab', async () => {
    document.body.innerHTML = `<button>Transcript</button>${YT_TRANSCRIPT}`;
    let clicked = false;
    document.querySelector('button')!.addEventListener('click', () => {
      clicked = true;
    });
    const root = await ensureTranscriptRoot();
    expect(root).not.toBeNull();
    expect(clicked).toBe(false);
  });

  it('clicks the Transcript tab and waits for the YouTube transcript to render', async () => {
    document.body.innerHTML = '<button>Transcript</button>';
    document.querySelector('button')!.addEventListener('click', () => {
      setTimeout(() => {
        document.body.insertAdjacentHTML('beforeend', YT_TRANSCRIPT);
      }, 50);
    });
    const root = await ensureTranscriptRoot();
    expect(root).not.toBeNull();
  });

  it('returns null when there is no transcript anywhere', async () => {
    document.body.innerHTML = '<video src="x.mp4"></video>';
    expect(await ensureTranscriptRoot()).toBeNull();
  });
});
