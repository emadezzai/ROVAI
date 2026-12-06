// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { isYouTubeHost } from '../../src/content/transcript';

const YT = 'www.youtube.com';
const WATCH = 'https://www.youtube.com/watch?v=abc123';

const CONTROLS = `<div class="ytp-right-controls"><button class="ytp-fullscreen-button"></button></div>`;

const marker = (time: string, title: string) => `
  <ytd-macro-markers-list-item-renderer>
    <div class="time">${time}</div>
    <div id="details"><h4>${title}</h4></div>
  </ytd-macro-markers-list-item-renderer>`;

// The button module keeps a per-videoId throttle cache — reset module state
// between tests so each scenario starts fresh.
async function freshModule() {
  vi.resetModules();
  return import('../../src/content/transcript');
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('isYouTubeHost', () => {
  it('accepts youtube hosts and rejects others', () => {
    expect(isYouTubeHost('www.youtube.com')).toBe(true);
    expect(isYouTubeHost('music.youtube.com')).toBe(true);
    expect(isYouTubeHost('www.youtube-nocookie.com')).toBe(true);
    expect(isYouTubeHost('notyoutube.com')).toBe(false);
    expect(isYouTubeHost('localhost')).toBe(false);
  });
});

describe('chapters explain button (feature 006)', () => {
  it('mounts next to the player controls when the video has ≥2 chapters (AC-01)', async () => {
    const { syncChaptersButton } = await freshModule();
    document.body.innerHTML = CONTROLS + marker('0:00', 'Intro') + marker('10:00', 'Part 2');
    syncChaptersButton(YT, WATCH);
    const btn = document.getElementById('cc-chapters-explain-btn');
    expect(btn).not.toBeNull();
    expect(btn?.textContent).toBe('اشرح الفيديو كامل');
    expect(btn?.parentElement?.classList.contains('ytp-right-controls')).toBe(true);
  });

  it('does not mount with fewer than 2 chapters (AC-03)', async () => {
    const { syncChaptersButton } = await freshModule();
    document.body.innerHTML = CONTROLS + marker('0:00', 'Intro');
    syncChaptersButton(YT, WATCH);
    expect(document.getElementById('cc-chapters-explain-btn')).toBeNull();

    document.body.innerHTML = CONTROLS;
    syncChaptersButton(YT, WATCH);
    expect(document.getElementById('cc-chapters-explain-btn')).toBeNull();
  });

  it('does not mount off YouTube (D-11)', async () => {
    const { syncChaptersButton } = await freshModule();
    document.body.innerHTML = CONTROLS + marker('0:00', 'A') + marker('1:00', 'B');
    syncChaptersButton('vimeo.com', 'https://vimeo.com/123');
    expect(document.getElementById('cc-chapters-explain-btn')).toBeNull();
  });

  it('does not mount when the watch player controls are absent', async () => {
    const { syncChaptersButton } = await freshModule();
    document.body.innerHTML = marker('0:00', 'A') + marker('1:00', 'B');
    syncChaptersButton(YT, WATCH);
    expect(document.getElementById('cc-chapters-explain-btn')).toBeNull();
  });

  it('leaves the existing "اشرح الدرس" player button working and coexists (AC-02)', async () => {
    const { syncChaptersButton, attachPlayerButton } = await freshModule();
    document.body.innerHTML =
      `<video src="x.mp4"></video>` + CONTROLS + marker('0:00', 'A') + marker('1:00', 'B');
    attachPlayerButton();
    syncChaptersButton(YT, WATCH);
    const player = document.getElementById('cc-player-explain-btn');
    const chapters = document.getElementById('cc-chapters-explain-btn');
    expect(player).not.toBeNull();
    expect(chapters).not.toBeNull();
    expect(player?.parentElement).toBe(chapters?.parentElement);
    expect(player?.nextSibling).toBe(chapters);
  });
});
