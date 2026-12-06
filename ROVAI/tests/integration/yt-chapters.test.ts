// Feature 006 — live browser verification of the YouTube chapters button and
// the VIDEO_TRANSCRIPT_REQ relay. Serves a synthetic youtube.com watch page via
// route interception so location.hostname really is youtube.com (the content
// script gates on it, D-11).
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');

if (!existsSync(resolve(distDir, 'manifest.json'))) {
  throw new Error(`dist/ not found — run \`npm run build\` before integration tests.`);
}

const WATCH_URL = 'https://www.youtube.com/watch?v=livech123';

function watchHtml(chapters: number): string {
  const markers = Array.from(
    { length: chapters },
    (_, i) => `
      <ytd-macro-markers-list-item-renderer>
        <div class="time">${i * 10}:00</div>
        <div id="details"><h4>Chapter ${i + 1}</h4></div>
      </ytd-macro-markers-list-item-renderer>`,
  ).join('');
  return `<!doctype html><html><head><title>Test Lecture - YouTube</title></head><body>
    <video src="x.mp4" style="width:640px;height:360px"></video>
    <div class="ytp-right-controls"><button class="ytp-fullscreen-button"></button></div>
    ${markers}
  </body></html>`;
}

async function launchExt(tag: string) {
  const userDataDir = `/tmp/rovai-yt-chapters-${tag}-pw`;
  rmSync(userDataDir, { recursive: true, force: true });
  mkdirSync(userDataDir, { recursive: true });
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${distDir}`,
      `--load-extension=${distDir}`,
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
    ],
  });
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 45_000 });
  return { context, sw };
}

test('006: chapters button mounts on a chaptered YouTube video and click stages pendingVideoStudy (AC-01, AC-02)', async () => {
  const { context, sw } = await launchExt('mount');
  try {
    await context.route('https://www.youtube.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: watchHtml(3) }),
    );
    const page = await context.newPage();
    page.on('console', (m) => console.log('[page]', m.type(), m.text()));
    page.on('pageerror', (e) => console.log('[pageerror]', e.message));
    await page.goto(WATCH_URL);
    await page.waitForSelector('video');

    // Both buttons coexist in .ytp-right-controls (AC-01, AC-02).
    const player = await page.waitForSelector('#cc-player-explain-btn', { timeout: 10_000 });
    const chapters = await page.waitForSelector('#cc-chapters-explain-btn', { timeout: 10_000 });
    expect(player).toBeTruthy();
    expect(await chapters.textContent()).toContain('اشرح الفيديو كامل');
    await page.screenshot({ path: 'test-results/006-chapters-button.png' });

    // Click stages pendingVideoStudy + fires STUDY_VIDEO (sidecar may not open
    // in headless — the storage payload is the observable contract).
    await chapters.click();
    const dbg = await page.evaluate(() => ({
      vid: document.getElementById('cc-chapters-explain-btn')?.textContent,
      toast: document.querySelector('[class*="toast" i], [id*="toast" i]')?.textContent ?? null,
    }));
    console.log('[dbg]', JSON.stringify(dbg));
    await page.waitForTimeout(1500);
    // The sidecar may open in headless and consume pendingVideoStudy into a
    // running session — check both keys (pending payload OR started session).
    const stored = await sw.evaluate(
      () =>
        new Promise<Record<string, unknown>>((resolve) =>
          chrome.storage.session.get(null, (r) => resolve(r)),
        ),
    );
    console.log('[storage keys]', Object.keys(stored));
    const pending = stored['pendingVideoStudy'] as
      | { videoId?: string; chapters?: unknown[]; videoTitle?: string }
      | undefined;
    const session = stored['videoStudySession'] as
      | { videoId?: string; flatLessons?: unknown[]; status?: string }
      | undefined;
    expect(pending || session).toBeTruthy();
    const v = pending ?? session!;
    expect(v.videoId).toBe('livech123');
    const units = pending ? pending.chapters! : session!.flatLessons!;
    expect(units).toHaveLength(3);
    if (pending) expect(pending.videoTitle).toBe('Test Lecture');
  } finally {
    await context.close();
  }
});

test('006: chapters button stays absent on a video without chapters (AC-03)', async () => {
  const { context } = await launchExt('absent');
  try {
    await context.route('https://www.youtube.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: watchHtml(1) }),
    );
    const page = await context.newPage();
    await page.goto(WATCH_URL);
    await page.waitForSelector('video');
    await page.waitForSelector('#cc-player-explain-btn', { timeout: 10_000 });
    // Give the chapter recheck a couple of cycles, then assert absence.
    await page.waitForTimeout(4500);
    expect(await page.$('#cc-chapters-explain-btn')).toBeNull();
  } finally {
    await context.close();
  }
});

test('006: VIDEO_TRANSCRIPT_REQ relay round-trips through the SW to the tab (contracts §1)', async () => {
  const { context, sw } = await launchExt('relay');
  try {
    await context.route('https://www.youtube.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: watchHtml(3) }),
    );
    const page = await context.newPage();
    await page.goto(WATCH_URL);
    await page.waitForSelector('#cc-chapters-explain-btn', { timeout: 10_000 });

    const res = await sw.evaluate(async () => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((t) => t.url && t.url.includes('watch?v=livech123'));
      if (!tab?.id) return { ok: false, error: 'tab not found' };
      return await chrome.tabs.sendMessage(tab.id, { type: 'VIDEO_TRANSCRIPT_REQ', payload: {} });
    });
    // The synthetic page has no captionTracks and no rendered transcript panel,
    // so the contract answer is ok:true with segments:null (missing) — proving
    // the full SW→content→SW round-trip works.
    expect(res).toBeTruthy();
    expect(res.ok).toBe(true);
    expect(res.segments).toBeNull();
    expect(res.reason).toBe('missing');
  } finally {
    await context.close();
  }
});
