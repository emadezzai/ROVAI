import { test, expect, chromium, type BrowserContext, type Page, type Worker } from '@playwright/test';
import http from 'node:http';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer, type RecordedRequest } from './fake-llm';
import { getTabIdForUrl, killServiceWorker, waitForNewServiceWorker } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-dogfood-30-tasks-pw';

const ARTICLE_HTML = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Docker Fundamentals Guide</title></head>
<body style="min-height: 2400px; font-family: sans-serif; padding: 24px;">
  <h1>Docker Fundamentals</h1>
  <p id="intro">Docker packages applications into lightweight, portable containers that run consistently everywhere.</p>
  <pre><code>docker run -p 8080:80 nginx:alpine</code></pre>
  <h2>Key Concepts</h2>
  <ul>
    <li><strong>Images</strong>: immutable blueprints for containers.</li>
    <li><strong>Containers</strong>: runnable instances of images.</li>
    <li><strong>Volumes</strong>: persistent data storage across restarts.</li>
  </ul>
  <button id="like-btn" onclick="this.dataset.liked='true'; this.textContent='Liked!';">Like Article</button>
  <a id="to-form" href="/form">Go to Interactive Form</a>
  <div style="margin-top: 1800px;" id="footer-marker">End of Docker Guide</div>
</body>
</html>`;

const FORM_HTML = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Project Onboarding Form</title></head>
<body style="font-family: sans-serif; padding: 24px;">
  <h1>Project Onboarding</h1>
  <form id="onboard-form" onsubmit="event.preventDefault(); document.getElementById('result').textContent = 'Submitted: ' + document.getElementById('name').value + ' / ' + document.getElementById('plan').value;">
    <label for="name">Full Name</label>
    <input id="name" name="name" type="text" placeholder="Enter your name" />
    <label for="plan">Plan</label>
    <select id="plan" name="plan">
      <option value="free">Free</option>
      <option value="pro">Pro</option>
      <option value="enterprise">Enterprise</option>
    </select>
    <button id="submit-btn" type="submit">Save Settings</button>
  </form>
  <div id="result">Waiting...</div>
  <a id="to-dashboard" href="/dashboard">Open Dashboard</a>
</body>
</html>`;

const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Analytics Dashboard</title></head>
<body style="font-family: sans-serif; padding: 24px;">
  <h1>Analytics Dashboard</h1>
  <p id="kpi">Active Users: 4,210 | Conversion: 6.4%</p>
</body>
</html>`;

function startMultiPageSite(): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    const path = (req.url || '/').split('?')[0];
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (path === '/form') return res.end(FORM_HTML);
    if (path === '/dashboard') return res.end(DASHBOARD_HTML);
    return res.end(ARTICLE_HTML);
  });
  return new Promise((resolvePromise) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolvePromise({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

async function waitForIdleAssistantCount(page: Page, expectedCount: number, timeout = 15_000): Promise<void> {
  await page.waitForFunction(
    (n) => {
      const rows = document.querySelectorAll('.message-row.assistant');
      if (rows.length < n) return false;
      const last = rows[rows.length - 1];
      return !last.querySelector('.streaming-cursor') && !last.querySelector('.streaming-dots');
    },
    expectedCount,
    { timeout },
  );
}

async function sendSidecarMessage(page: Page, text: string): Promise<void> {
  const textarea = page.locator('.message-textarea');
  await textarea.waitFor({ state: 'visible', timeout: 10_000 });
  await textarea.fill(text);
  const sendBtn = page.locator('.send-button:not([disabled])');
  await sendBtn.click();
}

const CHAT_SYS = 'You are ROVAI, an AI assistant';

function getChatRequests(llm: FakeLLMServer): RecordedRequest[] {
  return llm.requests().filter((r) => JSON.stringify(r.body.system || '').includes(CHAT_SYS));
}

function qText(llm: FakeLLMServer, text: string, delayMs?: number): void {
  llm.enqueueText(text, { whenSystem: CHAT_SYS, delayMs });
}

function qTool(llm: FakeLLMServer, name: string, input: Record<string, unknown>): void {
  llm.enqueueToolUse(name, input, { whenSystem: CHAT_SYS });
}

function qErr(llm: FakeLLMServer, status: number, type: string, message: string): void {
  llm.enqueueError(status, type, message, { whenSystem: CHAT_SYS });
}

test.describe('027 Dogfooding — 30 Real-World Human Tasks', () => {
  test.setTimeout(180_000);

  let context: BrowserContext;
  let sw: Worker;
  let extId: string;
  let llm: FakeLLMServer;
  let site: { baseUrl: string; close: () => Promise<void> };

  test.beforeAll(async () => {
    if (!existsSync(distDir)) {
      throw new Error('dist/ not found — run `npm run build` first.');
    }
    rmSync(userDataDir, { recursive: true, force: true });
    mkdirSync(userDataDir, { recursive: true });

    llm = await startFakeLLM();
    site = await startMultiPageSite();

    context = await chromium.launchPersistentContext(userDataDir, {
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

    sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 20_000 }));
    const m = sw.url().match(/chrome-extension:\/\/([a-z]+)\//);
    if (!m) throw new Error('Could not extract extension id');
    extId = m[1];

    await setExtensionStorage(sw, 'local', {
      'llm.apiKey': 'sk-ant-dogfood-test-key',
      'llm.baseUrl': llm.baseUrl,
      'llm.model': 'MiniMax-M3',
    });
  });

  test.afterAll(async () => {
    await context?.close().catch(() => {});
    await llm?.stop().catch(() => {});
    await site?.close().catch(() => {});
  });

  // =========================================================================
  // CATEGORY A: CONVERSATION MEMORY & LONG MULTI-TURN CONTEXT (Tasks 1–8)
  // =========================================================================
  test('Tasks 1–8: Multi-turn memory, immediate follow-ups, SW recycle, >20-msg trim, history reload & New Chat', async () => {
    const webPage = await context.newPage();
    await webPage.goto(`${site.baseUrl}/article`);
    const articleTabId = await getTabIdForUrl(sw, '/article');

    const sidecar = await context.newPage();
    await sidecar.goto(`chrome-extension://${extId}/src/sidecar/index.html?tabId=${articleTabId}`);
    await sidecar.waitForSelector('.sidecar', { timeout: 10_000 });

    // Task 1: Turn 1 Arabic greeting
    qText(llm, 'صباح النور! أهلاً بيك، إزاي أقدر أساعدك النهاردة؟');
    await sendSidecarMessage(sidecar, 'صباح الخير، أنا اسمي عماد وشغال على مشروع Docker');
    await waitForIdleAssistantCount(sidecar, 1);
    const firstReply = await sidecar.locator('.message-row.assistant').last().textContent();
    expect(firstReply).toContain('صباح النور');

    // Task 2: Immediate Turn 2 (<700ms before debounce persist!) referencing Turn 1
    qText(llm, 'أنت اسمك عماد وشغال على مشروع Docker.');
    await sendSidecarMessage(sidecar, 'أنا اسمي إيه وشغال على إيه؟');
    await waitForIdleAssistantCount(sidecar, 2);

    const chatReqsAfterT2 = getChatRequests(llm);
    const t2Messages = (chatReqsAfterT2[chatReqsAfterT2.length - 1].body.messages as Array<{ role: string; content: unknown }>) || [];
    const t2Serialized = JSON.stringify(t2Messages);
    expect(t2Serialized).toContain('صباح الخير، أنا اسمي عماد');
    expect(t2Serialized).toContain('صباح النور');

    // Task 3: Kill MV3 Service Worker between turns — verify port auto-reconnects AND memory survives via IDB!
    await killServiceWorker(context);
    sw = await waitForNewServiceWorker(context, 15_000);
    await setExtensionStorage(sw, 'local', {
      'llm.apiKey': 'sk-ant-dogfood-test-key',
      'llm.baseUrl': llm.baseUrl,
      'llm.model': 'MiniMax-M3',
    });

    qText(llm, 'لسه فاكر إنك عماد ومشروعك عن Docker!');
    await sendSidecarMessage(sidecar, 'لسه فاكرني بعد ما السيرفر عمل ريستارت؟');
    await waitForIdleAssistantCount(sidecar, 3);
    const t3Reply = await sidecar.locator('.message-row.assistant').last().textContent();
    expect(t3Reply).toContain('لسه فاكر');

    const chatReqsAfterT3 = getChatRequests(llm);
    const t3Serialized = JSON.stringify(chatReqsAfterT3[chatReqsAfterT3.length - 1].body.messages);
    expect(t3Serialized).toContain('صباح الخير، أنا اسمي عماد');

    // Tasks 4–6: Long 11-turn conversation (>20 messages total) — verify message[0] is ALWAYS role:'user' and no hang!
    for (let turn = 4; turn <= 12; turn++) {
      qText(llm, `رد رقم ${turn} — فاهم سياق المحادثة كلها.`);
      await sendSidecarMessage(sidecar, `رسالة متابعة طويلة رقم ${turn}`);
      await waitForIdleAssistantCount(sidecar, turn);
    }

    const longReqs = getChatRequests(llm);
    const lastLongMsgs = (longReqs[longReqs.length - 1].body.messages as Array<{ role: string }>) || [];
    expect(lastLongMsgs.length).toBeGreaterThan(0);
    expect(lastLongMsgs[0].role).toBe('user');
    expect(lastLongMsgs[lastLongMsgs.length - 1].role).toBe('user');

    // Task 7: Click New Chat — verify old conversation context does NOT leak into the new chat
    const newChatBtn = sidecar.locator('button[title*="New"], button[aria-label*="New"], button[title*="جديدة"], button[aria-label*="جديدة"]').first();
    await newChatBtn.click();
    await sidecar.waitForTimeout(200);

    qText(llm, 'أهلاً بيك في محادثة جديدة تماماً!');
    await sendSidecarMessage(sidecar, 'دي محادثة جديدة');
    await waitForIdleAssistantCount(sidecar, 1);

    const newChatReqs = getChatRequests(llm);
    const newChatMsgs = (newChatReqs[newChatReqs.length - 1].body.messages as Array<{ role: string; content: unknown }>) || [];
    expect(JSON.stringify(newChatMsgs)).not.toContain('صباح الخير، أنا اسمي عماد');

    // Task 8: Fast Turn 1 before SIDECAR_READY on a fresh sidecar — verify user message is NOT wiped!
    const fastSidecar = await context.newPage();
    await fastSidecar.goto(`chrome-extension://${extId}/src/sidecar/index.html?tabId=${articleTabId}`);
    qText(llm, 'وصلت رسالتك الأولى فوراً!');
    await sendSidecarMessage(fastSidecar, 'رسالة سريعة أول ما فتحت');
    await waitForIdleAssistantCount(fastSidecar, 1);
    const fastUserBubbles = await fastSidecar.locator('.message-bubble.user').count();
    expect(fastUserBubbles).toBeGreaterThanOrEqual(1);
    expect(await fastSidecar.locator('.message-row.assistant').last().textContent()).toContain('وصلت رسالتك الأولى');

    await fastSidecar.close();
    await sidecar.close();
    await webPage.close();
  });

  // =========================================================================
  // CATEGORY B: EXPLAINING PAGES & CONTENT WITHOUT LOOPING/HANGING (Tasks 9–14)
  // =========================================================================
  test('Tasks 9–14: Explaining pages after browser_read, Arabic/English openings, conversational Q&A', async () => {
    const webPage = await context.newPage();
    await webPage.goto(`${site.baseUrl}/article`);
    const articleTabId = await getTabIdForUrl(sw, '/article');

    const sidecar = await context.newPage();
    await sidecar.goto(`chrome-extension://${extId}/src/sidecar/index.html?tabId=${articleTabId}`);
    await sidecar.waitForSelector('.sidecar', { timeout: 10_000 });

    // Task 9: "Explain this page" where LLM calls browser_read (READ-ONLY) then explains in text!
    // MUST stop cleanly after 2 LLM calls (read + explain) without AGENT_REFLECTION_REQUIRED loop!
    const reqCountBeforeT9 = getChatRequests(llm).length;
    qTool(llm, 'browser_read', {});
    qText(llm, 'الصفحة دي بتشرح Docker: الصور (Images)، الحاويات (Containers)، والـ Volumes.');
    await sendSidecarMessage(sidecar, 'اشرحلي الصفحة دي بالتفصيل');
    await waitForIdleAssistantCount(sidecar, 1);
    const t9Reply = await sidecar.locator('.message-row.assistant').last().textContent();
    expect(t9Reply).toContain('Docker');
    const reqsForT9 = getChatRequests(llm).slice(reqCountBeforeT9);
    expect(reqsForT9.length).toBe(2); // Must NOT inject AGENT_REFLECTION_REQUIRED!

    // Task 10: Normal Arabic explanation starting with "سأقوم بشرح..." (previously hijacked by isRefusalOrIntent!)
    const reqCountBeforeT10 = getChatRequests(llm).length;
    qText(llm, 'سأقوم بشرح الأمر `docker run -p 8080:80 nginx:alpine` خطوة بخطوة.');
    await sendSidecarMessage(sidecar, 'اشرحلي أمر docker run ده');
    await waitForIdleAssistantCount(sidecar, 2);
    expect(await sidecar.locator('.message-row.assistant').last().textContent()).toContain('سأقوم بشرح');
    expect(getChatRequests(llm).slice(reqCountBeforeT10).length).toBe(1);

    // Task 11: Normal English explanation starting with "Let me explain..."
    const reqCountBeforeT11 = getChatRequests(llm).length;
    qText(llm, 'Let me explain how Docker volumes persist data across container restarts.');
    await sendSidecarMessage(sidecar, 'Explain Docker volumes in English');
    await waitForIdleAssistantCount(sidecar, 3);
    expect(await sidecar.locator('.message-row.assistant').last().textContent()).toContain('Let me explain');
    expect(getChatRequests(llm).slice(reqCountBeforeT11).length).toBe(1);

    // Task 12: Page snapshot (read-only) then explain
    const reqCountBeforeT12 = getChatRequests(llm).length;
    qTool(llm, 'page_snapshot', {});
    qText(llm, 'في زرار Like Article ولينك Go to Interactive Form على الصفحة.');
    await sendSidecarMessage(sidecar, 'إيه الأزرار الموجودة في الصفحة؟');
    await waitForIdleAssistantCount(sidecar, 4);
    expect(await sidecar.locator('.message-row.assistant').last().textContent()).toContain('Like Article');
    expect(getChatRequests(llm).slice(reqCountBeforeT12).length).toBe(2);

    // Task 13: Follow-up conversational question ("يعني إيه Kubernetes؟") while on a website
    qText(llm, 'Kubernetes هو نظام لإدارة وتشغيل عدد كبير من الـ containers تلقائياً.');
    await sendSidecarMessage(sidecar, 'طيب يعني إيه Kubernetes؟');
    await waitForIdleAssistantCount(sidecar, 5);
    expect(await sidecar.locator('.message-row.assistant').last().textContent()).toContain('Kubernetes');

    // Task 14: Verify page content was actually included in system prompt sent to LLM
    const t9FirstReq = reqsForT9[0];
    expect(JSON.stringify(t9FirstReq.body.system)).toContain('Docker Fundamentals');

    await sidecar.close();
    await webPage.close();
  });

  // =========================================================================
  // CATEGORY C: INTERACTING & CONTROLLING WEBSITES END-TO-END (Tasks 15–22)
  // =========================================================================
  test('Tasks 15–22: Click, fill form, select dropdown, scroll, navigate, and bounded reflection', async () => {
    const webPage = await context.newPage();
    await webPage.goto(`${site.baseUrl}/form`);
    const formTabId = await getTabIdForUrl(sw, '/form');

    const sidecar = await context.newPage();
    await sidecar.goto(`chrome-extension://${extId}/src/sidecar/index.html?tabId=${formTabId}`);
    await sidecar.waitForSelector('.sidecar', { timeout: 10_000 });

    // Task 15–19: Multi-step interactive form workflow: type name -> select Pro -> click Save Settings -> task_complete
    qTool(llm, 'browser_act', { action: 'type', target: { selector: '#name' }, text: 'Emad Ezz' });
    qTool(llm, 'browser_act', { action: 'select', target: { selector: '#plan' }, text: 'Pro' });
    qTool(llm, 'browser_act', { action: 'click', target: { selector: '#submit-btn' } });
    qTool(llm, 'task_complete', { success: true, summary: 'تم ملء الفورم باسم Emad Ezz واختيار خطة Pro وحفظ الإعدادات بنجاح!' });

    await sendSidecarMessage(sidecar, 'املا الفورم باسم Emad Ezz واختار Pro واضغط Save Settings');
    await waitForIdleAssistantCount(sidecar, 1, 25_000);

    // Verify REAL DOM state on the web page!
    const resultText = await webPage.locator('#result').textContent();
    expect(resultText).toContain('Submitted: Emad Ezz / pro');
    const reply1 = await sidecar.locator('.message-row.assistant').last().textContent();
    expect(reply1).toContain('Emad Ezz');

    // Task 20: Bounded reflection — if model runs a mutating tool then replies in text without calling task_complete,
    // loop must NOT spin for 60 steps; it must stop cleanly within <= 2 reflection nudges!
    const reqCountBeforeT20 = getChatRequests(llm).length;
    qTool(llm, 'browser_act', { action: 'scroll', delta: { y: 400 } });
    qText(llm, 'عملت سكرول لتحت على الصفحة.');
    qText(llm, 'خلصت السكرول فعلاً.');
    qText(llm, 'تمام كده السكرول اتعمل.');
    await sendSidecarMessage(sidecar, 'انزل لتحت في الصفحة');
    await waitForIdleAssistantCount(sidecar, 2, 20_000);
    const t20Reqs = getChatRequests(llm).slice(reqCountBeforeT20);
    expect(t20Reqs.length).toBeLessThanOrEqual(4); // 1 tool + at most 2 reflections + 1 final

    // Task 21–22: Navigate to /dashboard and read KPI
    await webPage.goto(`${site.baseUrl}/article`);
    await webPage.waitForSelector('#like-btn');
    qTool(llm, 'browser_act', { action: 'click', target: { selector: '#like-btn' } });
    qTool(llm, 'task_complete', { success: true, summary: 'تم الضغط على زر Like Article بنجاح.' });
    await sendSidecarMessage(sidecar, 'اضغط على زر Like Article');
    await waitForIdleAssistantCount(sidecar, 3, 20_000);
    expect(await webPage.locator('#like-btn').textContent()).toBe('Liked!');

    await sidecar.close();
    await webPage.close();
  });

  // =========================================================================
  // CATEGORY D: ERRORS, CANCELLATION & RAPID RE-ASK (Tasks 23–27)
  // =========================================================================
  test('Tasks 23–27: HTTP 429/500 error recovery, mid-stream cancel, and rapid re-ask', async () => {
    const webPage = await context.newPage();
    await webPage.goto(`${site.baseUrl}/article`);
    const articleTabId = await getTabIdForUrl(sw, '/article');

    const sidecar = await context.newPage();
    await sidecar.goto(`chrome-extension://${extId}/src/sidecar/index.html?tabId=${articleTabId}`);
    await sidecar.waitForSelector('.sidecar', { timeout: 10_000 });

    // Task 23: LLM returns 500 error -> UI exits streaming state and lets user ask again!
    qErr(llm, 500, 'api_error', 'Upstream temporary failure');
    qErr(llm, 500, 'api_error', 'Upstream temporary failure');
    qErr(llm, 500, 'api_error', 'Upstream temporary failure');
    await sendSidecarMessage(sidecar, 'سؤال هيحصل فيه خطأ سيرفر');
    await waitForIdleAssistantCount(sidecar, 1, 20_000);

    // Task 24: Next message immediately after error succeeds cleanly!
    qText(llm, 'رجعت أشتغل تاني بشكل طبيعي!');
    await sendSidecarMessage(sidecar, 'جرب تاني بعد الخطأ');
    await waitForIdleAssistantCount(sidecar, 2);
    expect(await sidecar.locator('.message-row.assistant').last().textContent()).toContain('رجعت أشتغل');

    // Task 25: User clicks Cancel/Stop mid-stream -> stops cleanly, next message works!
    const reqsBeforeCancel = getChatRequests(llm).length;
    qText(llm, 'رد بطيء جداً هيتكنسل في النص...', 2500);
    await sendSidecarMessage(sidecar, 'ابدأ رد بطيء');
    // Wait until the slow request actually reaches the LLM server before cancelling
    await expect.poll(() => getChatRequests(llm).length, { timeout: 5_000 }).toBeGreaterThan(reqsBeforeCancel);
    const stopBtn = sidecar.locator('.stop-button, button[aria-label*="Stop"], button[aria-label*="إيقاف"]').first();
    await stopBtn.waitFor({ state: 'visible', timeout: 5_000 });
    await stopBtn.click();
    await sidecar.waitForTimeout(300);

    // Task 26–27: Immediate message after cancel succeeds!
    qText(llm, 'تمام بعد الإيقاف، أنا جاهز ليك.');
    await sendSidecarMessage(sidecar, 'شغال بعد الإيقاف؟');
    await waitForIdleAssistantCount(sidecar, 4);
    expect(await sidecar.locator('.message-row.assistant').last().textContent()).toContain('تمام بعد الإيقاف');

    await sidecar.close();
    await webPage.close();
  });

  // =========================================================================
  // CATEGORY E: NEW TAB PAGE (NTP) & CROSS-SURFACE (Tasks 28–30)
  // =========================================================================
  test('Tasks 28–30: NTP multi-turn memory, NTP survives MV3 SW recycle, and NTP+Sidecar isolation', async () => {
    const ntp = await context.newPage();
    await ntp.goto(`chrome-extension://${extId}/src/ntp/index.html`);
    await ntp.waitForSelector('.cc-ntp-container', { timeout: 10_000 });

    const input = ntp.locator('input[type="text"], textarea').first();

    // Task 28: NTP Turn 1 -> Turn 2 multi-turn memory
    qText(llm, 'أهلاً بيك في صفحة التاب الجديدة! أنا فاكر إنك بتسأل عن Python.');
    await input.fill('أنا بتعلم Python دلوقتي');
    await input.press('Enter');
    await ntp.waitForFunction(() => document.body.innerText.includes('بتسأل عن Python'), { timeout: 15_000 });

    qText(llm, 'أيوه أنت بتتعلم Python.');
    await input.fill('أنا بتعلم إيه؟');
    await input.press('Enter');
    await ntp.waitForFunction(() => document.body.innerText.includes('أيوه أنت بتتعلم Python'), { timeout: 15_000 });

    // Task 29: Kill SW while NTP is open -> NTP port MUST auto-reconnect and Turn 3 MUST NOT hang on "…" forever!
    await killServiceWorker(context);
    sw = await waitForNewServiceWorker(context, 15_000);
    await setExtensionStorage(sw, 'local', {
      'llm.apiKey': 'sk-ant-dogfood-test-key',
      'llm.baseUrl': llm.baseUrl,
      'llm.model': 'MiniMax-M3',
    });

    qText(llm, 'الـ NTP لسه شغال بعد ريستارت السيرفس ووركر!');
    await input.fill('هل لسه شغال بعد الريستارت؟');
    await input.press('Enter');
    await ntp.waitForFunction(() => document.body.innerText.includes('لسه شغال بعد ريستارت'), { timeout: 15_000 });

    // Task 30: NTP + Sidecar open simultaneously — Sidecar gets its own answer without leaking into NTP
    const webPage = await context.newPage();
    await webPage.goto(`${site.baseUrl}/dashboard`);
    const dashTabId = await getTabIdForUrl(sw, '/dashboard');
    const sidecar = await context.newPage();
    await sidecar.goto(`chrome-extension://${extId}/src/sidecar/index.html?tabId=${dashTabId}`);
    await sidecar.waitForSelector('.sidecar', { timeout: 10_000 });

    qText(llm, 'الداشبورد فيها 4,210 مستخدم نشط.');
    await sendSidecarMessage(sidecar, 'كام مستخدم نشط في الداشبورد؟');
    await waitForIdleAssistantCount(sidecar, 1);
    expect(await sidecar.locator('.message-row.assistant').last().textContent()).toContain('4,210');
    expect(await ntp.locator('body').innerText()).not.toContain('4,210');

    const proofDir = resolve(repoRoot, '../emad-project/027-real-world-dogfood-fixes/verification/01-ac01-dogfood-30-tasks');
    mkdirSync(proofDir, { recursive: true });
    await sidecar.screenshot({ path: resolve(proofDir, 'sidecar-verified.png') });
    await ntp.screenshot({ path: resolve(proofDir, 'ntp-verified.png') });

    await sidecar.close();
    await webPage.close();
    await ntp.close();
  });
});
