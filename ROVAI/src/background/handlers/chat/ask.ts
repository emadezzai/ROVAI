import type Anthropic from '@anthropic-ai/sdk';
import { createScopedLogger } from '../../../shared/logger';
import * as streams from '../../chat/streams';
import * as chatHistory from '../../chat/history';
import { createChatSink } from '../../chat/agent-adapter';
import { acquire as acquireKeepalive, release as releaseKeepalive } from '../../agent/keepalive';
import { markInflight, clearInflight } from '../../recovery';
import { MSG } from '../../../shared/ipc/types';
import { broadcast } from '../../state';
import { stopOverlay } from '../overlay';
import { getLLMConfig } from '../../llm/config';
import { AgentTask } from '../../agent/loop';
import { buildSystemPrompt } from '../../../shared/llm/prompts';
import { type GenericMessage } from '../../../shared/llm/messages';
import { BROWSER_TOOLS } from '../../../shared/llm/tools';
import { PAGE_READER_TOOLS } from '../../agent/observation';
import { detachTabDebugger } from '../../capture/debugger';
import { getSkill, applySkill, listSkills } from '../../../shared/skills/registry';
import { promoteTrustedSkillOnManualRun } from '../../../shared/skills/install';
import {
  buildCatalog,
  createStaticSkillRuntime,
  outputToolDef,
  READ_SKILL_FILE,
  READ_SKILL_FILE_TOOL_DEF,
  readRecentSkills,
  recordSkillRecent,
  scopeTools,
} from '../../skills/runtime';
import { checkRequirements } from '../../skills/mcp-requirements';
import { finalizeRunWithTraceCount, recordRun, type SkillRunTrigger } from '../../skills/runs';
import { runWorkflow } from '../../skills/workflow';
import { mcpRegistry } from '../../mcp/registry';
import { listSkillFiles } from '../../../shared/skills/files';
import { setTranscript, appendTurn } from '../../transcript-store';
import { routeTurn } from '../../../shared/llm/model-router';
import { getMemoriesBlock } from '../../../shared/storage/memories';
import {
  toImageBlock,
  getActiveTab,
  getActivePageContent,
  type PageImageRef,
  type PageVideoRef,
} from './context';

const log = createScopedLogger('handlers/chat/ask');

const READ_ONLY_TOOLS = BROWSER_TOOLS.filter(
  (t) => PAGE_READER_TOOLS.has(t.name) || t.name === 'browser_get_url_content' || t.name === 'task_complete',
);

export async function handleUserAsk(msg: { type: string; payload?: unknown }): Promise<unknown> {
    const payload = msg.payload as
      | {
          conversationId?: string;
          question?: string;
          tabId?: number;
          context?: { selection?: string; url?: string; title?: string; tabId?: number };
          images?: Array<{ dataUrl?: string; url?: string; name?: string }>;
          skillId?: string;
          explicitNoSkill?: boolean;
          replaceTurnOf?: string;
          skillArgs?: Record<string, string>;
          workflowStartAt?: number;
          workflowRetryAgent?: boolean;
          launchTrigger?: SkillRunTrigger;
          isolated?: boolean;
          readOnly?: boolean;
        }
      | undefined;
    const conversationId =
      typeof payload?.conversationId === 'string' && payload.conversationId.trim()
        ? payload.conversationId.trim()
        : '';
    if (!conversationId) {
      return { ok: false, code: 'invalid-payload', message: 'conversationId is required' };
    }

    const started = streams.start(conversationId);
    if (!started.ok) {
      broadcast('sidecar', {
        type: MSG.ERROR,
        conversationId,
        payload: {
          code: 'too-many-streams',
          message: '3 chats are already running — stop one first',
        },
      });
      return {
        ok: false,
        code: 'too-many-streams',
        message: '3 chats are already running — stop one first',
      };
    }
    const { signal } = started;
    const emitSidecar = (event: Record<string, unknown>): void => {
      const payloadWithConv = { ...event, conversationId };
      const sentSidecar = broadcast('sidecar', payloadWithConv, { fallbackToRuntime: false });
      const sentNtp = broadcast('ntp', payloadWithConv, { fallbackToRuntime: false });
      if (sentSidecar + sentNtp === 0) {
        broadcast('sidecar', payloadWithConv, { fallbackToRuntime: true });
      }
    };

    const question = payload?.question || '';
    const context = payload?.context;
    const isolated = payload?.isolated === true;
    const readOnly = payload?.readOnly === true;
    const attachments = Array.isArray(payload?.images) ? payload.images.slice(0, 12) : [];
    const rawSkillId = typeof payload?.skillId === 'string' ? payload.skillId : undefined;
    const explicitNoSkill = payload?.explicitNoSkill === true || rawSkillId === 'none';
    const skillId = rawSkillId && rawSkillId !== 'none' ? rawSkillId : undefined;
    const skillArgs = payload?.skillArgs;
    const workflowStartAt = typeof payload?.workflowStartAt === 'number' ? payload.workflowStartAt : undefined;
    const workflowRetryAgent = payload?.workflowRetryAgent === true;
    const requestedTabId =
      typeof payload?.tabId === 'number'
        ? payload.tabId
        : typeof context?.tabId === 'number'
          ? context.tabId
          : undefined;

    log.debug('USER_ASK received:', question);
    acquireKeepalive(`chat:${conversationId}`);

    (async () => {
      let agentTabId: number | undefined;
      await markInflight(conversationId, requestedTabId).catch(() => {});
      try {
        const config = await getLLMConfig();
        if (!config.configured) {
          const notConfigured = 'Please add an AI provider and choose a model in ROVAI Settings → Providers.';
          emitSidecar({ type: MSG.ASSISTANT_TOKEN, token: notConfigured });
          emitSidecar({ type: MSG.ASSISTANT_DONE, content: notConfigured });
          return;
        }

        // 1. Fetch active tab & real page content. The sidecar tells us which tab
        // it is looking at (requestedTabId) — trust that over our own guess so the
        // thread and the page context stay bound to the same tab.
        const activeTab = requestedTabId
          ? await chrome.tabs.get(requestedTabId).catch(() => undefined)
          : await getActiveTab();
        agentTabId = activeTab?.id ?? requestedTabId;

        // NTP background mode (emad 002): when the ask is bound to our own
        // New Tab chat page, the agent must browse in background tabs and
        // never navigate/cover this tab. Streaming/history still key on
        // agentTabId so the answer lands in the same page.
        const ntpPrefix =
          typeof chrome !== 'undefined' && chrome.runtime?.getURL
            ? chrome.runtime.getURL('src/ntp/index.html')
            : '';
        const isNtpTab = Boolean(ntpPrefix && activeTab?.url?.startsWith(ntpPrefix));
        const ntpTabId = isNtpTab ? agentTabId : undefined;
        // One task id per ask turn so taskTabTracker actually groups this
        // turn's background tabs (previously each tool call got its own id).
        const turnTaskId = `ask-${agentTabId ?? 0}-${Date.now()}`;
        let pageUrl = context?.url || activeTab?.url || '';
        let pageTitle = context?.title || activeTab?.title || '';
        let pageText = '';
        let pageImages: PageImageRef[] = [];
        let pageVideos: PageVideoRef[] = [];

        if (
          !isolated &&
          activeTab?.id &&
          pageUrl &&
          !pageUrl.startsWith('chrome://') &&
          !pageUrl.startsWith('chrome-extension://') &&
          !pageUrl.startsWith('devtools://') &&
          !pageUrl.startsWith('about:')
        ) {
          try {
            const pageData = await getActivePageContent(activeTab.id);
            if (pageData.url) pageUrl = pageData.url;
            if (pageData.title) pageTitle = pageData.title;
            if (pageData.text) pageText = pageData.text;
            if (pageData.images?.length) pageImages = pageData.images.slice(0, 14);
            if (pageData.videos?.length) pageVideos = pageData.videos.slice(0, 6);
          } catch (err) {
            log.warn('Failed to read active page data:', err);
          }
        }

        // Make the page's own images/videos available to embed inline in the answer.
        // If the user already provided explicit attachments (e.g. video frames captured
        // from a transcript), do NOT broadcast PAGE_MEDIA or inject pageImages, as they
        // would overwrite attachment IDs 1..N and inject unrelated images (e.g. recommendation thumbnails).
        const hasExplicitAttachments = attachments.length > 0;

        if (!isolated && !hasExplicitAttachments && (pageImages.length || pageVideos.length) && agentTabId != null) {
          emitSidecar({
            type: 'PAGE_MEDIA',
            tabId: agentTabId,
            images: pageImages.map((img, i) => ({
              id: String(i + 1),
              src: img.src,
              alt: img.alt,
            })),
            videos: pageVideos.map((v, i) => ({
              id: String(pageImages.length + i + 1),
              kind: v.kind,
              src: v.src,
              poster: v.poster,
              title: v.title,
            })),
          });
        }

        // 2. Build rich page context for prompt
        const pageContextParts: string[] = [];
        if (pageUrl) {
          pageContextParts.push(`Current Page URL: ${pageUrl}`);
        }
        if (pageTitle) {
          pageContextParts.push(`Page Title: ${pageTitle}`);
        }
        if (context?.selection) {
          pageContextParts.push(`User Selected Text:\n"""\n${context.selection}\n"""`);
        }
        if (pageText) {
          pageContextParts.push(`Current Page Content (excerpt):\n"""\n${pageText.slice(0, 25000)}\n"""`);
        }
        if (!hasExplicitAttachments && pageImages.length) {
          const list = pageImages
            .map(
              (img, i) =>
                `${i + 1}. ${img.alt ? `alt: "${img.alt}"` : '(no alt)'}${
                  img.context ? ` — near: "${img.context.slice(0, 140)}"` : ''
                }`,
            )
            .join('\n');
          pageContextParts.push(
            `Images already on this page (embed the relevant ones in your answer by writing [[img:N]] on its own line at the right spot — N is the number below):\n${list}`,
          );
        }
        if (pageVideos.length) {
          const list = pageVideos
            .map(
              (v, i) =>
                `${pageImages.length + i + 1}. ${v.kind}${v.title ? ` "${v.title}"` : ''}${
                  v.context ? ` — near: "${v.context.slice(0, 140)}"` : ''
                }`,
            )
            .join('\n');
          pageContextParts.push(
            `Videos on this page (embed with [[video:N]] on its own line where relevant — the user can play them inline):\n${list}`,
          );
        }

        const memoriesBlock = await getMemoriesBlock();
        let systemPrompt = buildSystemPrompt({
          mode: 'agent',
          pageContext: pageContextParts.length > 0 ? pageContextParts.join('\n\n') : undefined,
          selection: context?.selection,
        });
        if (memoriesBlock) {
          systemPrompt += `\n\n${memoriesBlock}`;
        }

        // 2b. Fold in the active slash-command skill locally:
        // its instructions, tool restrictions and model override apply to this turn.
        let effectiveQuestion = question;
        // Feature 005: isolated lesson calls are pure text — no browser tools,
        // so a "شرح الكورس" prompt can never click/navigate the page (e.g.
        // wander onto a quiz and start solving it).
        // readOnly turns (suggestion chips) can observe the page but never
        // drive it — mutating tools are removed so nothing reloads the tab.
        let effectiveTools = isolated ? [] : readOnly ? READ_ONLY_TOOLS : BROWSER_TOOLS;
        // `model` is a user pin (`entryId:modelId`), 'auto' (route per turn) or 'default' (the slot's model).
        let effectiveModel: string | undefined = config.model === 'default' ? undefined : config.model;
        let effectiveSlot: 'chat' | 'fast' = 'chat';
        let activeExplicitSkillRuntime: ReturnType<typeof createStaticSkillRuntime> | undefined;
        let activeExplicitSkillTools: typeof effectiveTools | undefined;
        let explicitRunId: string | undefined;
        if (skillId) {
          const skill = await getSkill(skillId).catch(() => null);
          if (skill) {
            void promoteTrustedSkillOnManualRun(skill.id);
            if ((skill.requires?.mcp?.length ?? 0) > 0) {
              await mcpRegistry.loadPersisted().catch(() => {});
            }
            const reqCheck = checkRequirements(skill);
            if (!reqCheck.ok) {
              emitSidecar({
                type: MSG.SKILL_RUN_STATE,
                payload: {
                  state: 'locked',
                  conversationId,
                  skillId: skill.id,
                  slug: skill.slug,
                  name: skill.name,
                  missing: reqCheck.missing,
                  signIn: reqCheck.signIn,
                  drift: reqCheck.drift,
                },
              });
              emitSidecar({ type: MSG.ASSISTANT_DONE, content: '' });
              return;
            }
            if (skill.kind === 'workflow') {
              void recordSkillRecent(skill.slug);
              const handle = runWorkflow(skill, {
                tabId: agentTabId ?? null,
                inputs: { input: question, ...(skillArgs ?? {}) },
                signal,
                conversationId,
                trigger: 'slash',
                startAt: workflowStartAt,
                retryFailedAsAgent: workflowRetryAgent,
              });
              const wfRes = await handle.done;
              const summary =
                wfRes.status === 'done'
                  ? `Workflow "${skill.name}" completed (${skill.steps.length} steps).`
                  : wfRes.status === 'stopped'
                    ? `Workflow "${skill.name}" stopped by user.`
                    : `Workflow "${skill.name}" failed${wfRes.failedStep ? ` at step ${wfRes.failedStep.index + 1}: ${wfRes.failedStep.error}` : ''}.`;
              if (!isolated) {
                chatHistory.append(conversationId, [
                  { role: 'user', content: question },
                  { role: 'assistant', content: summary },
                ]);
              }
              emitSidecar({ type: MSG.ASSISTANT_TOKEN, token: summary, tabId: agentTabId });
              emitSidecar({ type: MSG.ASSISTANT_DONE, content: summary, tabId: agentTabId });
              return;
            }
            const applied = applySkill(
              skill,
              { systemPrompt, question, tools: BROWSER_TOOLS, model: config.model },
              skillArgs,
            );
            systemPrompt = applied.systemPrompt;
            effectiveQuestion = applied.question;
            const mcpDefs = (skill.requires?.mcp?.length ?? 0) > 0 ? mcpRegistry.toolDefs() : [];
            const scoped = scopeTools(skill, [...(applied.tools as typeof BROWSER_TOOLS), ...mcpDefs]);
            effectiveTools = isolated
              ? []
              : readOnly
                ? READ_ONLY_TOOLS
                : (scoped as typeof BROWSER_TOOLS);
            effectiveModel = applied.model;
            const liveFiles = await listSkillFiles(skill.id).catch(() => []);
            const fileIndex =
              liveFiles.length > 0
                ? liveFiles.map((r) => ({ path: r.path, size: r.size, mime: r.mime }))
                : skill.files ?? [];
            if (fileIndex.length > 0 && !isolated) {
              systemPrompt += `\n\nFiles (read with ${READ_SKILL_FILE}):\n${fileIndex
                .map((f) => `- ${f.path} (${f.size} B, ${f.mime})`)
                .join('\n')}`;
            }
            const hasOutputSchema = skill.output && skill.output.format !== 'text';
            if (!isolated && (fileIndex.length > 0 || mcpDefs.length > 0 || hasOutputSchema)) {
              activeExplicitSkillRuntime = createStaticSkillRuntime({ ...skill, files: fileIndex });
              const extras = [
                ...(fileIndex.length > 0 ? [READ_SKILL_FILE_TOOL_DEF] : []),
                ...(hasOutputSchema ? [outputToolDef(skill)] : []),
              ];
              if (extras.length > 0) {
                activeExplicitSkillTools = extras as unknown as typeof effectiveTools;
              }
            }
            void recordSkillRecent(skill.slug);
            const runRec = await recordRun({
              skillId: skill.id,
              skillSlug: skill.slug,
              skillName: skill.name,
              conversationId,
              taskIds: [turnTaskId],
              inputs: { input: question, ...(skillArgs ?? {}) },
              model: effectiveModel,
              trigger: payload?.launchTrigger ?? 'slash',
              status: 'running',
            }).catch(() => null);
            explicitRunId = runRec?.id;
            log.info(`Applied skill "${skill.slug}" (kind=${skill.kind})`);
          }
        }

        const cat =
          !skillId && !explicitNoSkill && !isolated
            ? buildCatalog(
                typeof listSkills === 'function' ? await listSkills().catch(() => []) : [],
                {
                  url: pageUrl,
                  recent: await readRecentSkills(),
                  availableToolNames: new Set(effectiveTools.map((t) => t.name)),
                },
              )
            : null;

        if (effectiveModel === 'default') effectiveModel = undefined;

        // "Auto" model routing: cheap turns → fast model, heavy → flagship.
        // A skill's own model override wins (it never comes back as 'auto'
        // unless the skill itself set that, which means "route me").
        if (effectiveModel === 'auto') {
          const route = routeTurn({
            text: effectiveQuestion,
            hasAttachments: attachments.length > 0,
          });
          effectiveSlot = route.slot;
          effectiveModel = route.model;
          log.debug(`auto-routed → slot ${effectiveSlot}${effectiveModel ? ` model ${effectiveModel}` : ''}`);
        }

        const history = [...(await chatHistory.get(conversationId, { isolated, question }))];
        if (payload?.replaceTurnOf && history.length >= 2) {
          if (history[history.length - 1]?.role === 'assistant') history.pop();
          if (history[history.length - 1]?.role === 'user') history.pop();
        }

        let userContent: GenericMessage['content'] = effectiveQuestion;
        if (attachments.length) {
          const blocks: Anthropic.ContentBlockParam[] = [];
          for (const a of attachments) {
            const b = await toImageBlock(a);
            if (b) blocks.push(b);
          }
          if (blocks.length) {
            blocks.push({
              type: 'text',
              text: effectiveQuestion || 'Please look at the attached image(s).',
            });
            userContent = blocks;
          }
        }
        history.push({ role: 'user', content: userContent });
        const boundedHistory = chatHistory.sliceRecent(history, 20);

        // Keep a text-only copy for export_conversation — `history` holds image
        // blocks and tool plumbing that no document should carry.
        setTranscript(agentTabId, [
          ...boundedHistory.slice(0, -1).map((m) => ({
            role: String(m.role || 'assistant'),
            content: typeof m.content === 'string' ? m.content : '',
          })),
          { role: 'user', content: effectiveQuestion, timestamp: Date.now() },
        ]);

        // 4. Unified AgentTask execution
        const { sink, state: sinkState } = createChatSink({
          conversationId,
          tabId: agentTabId,
        });
        sinkState.screenshotCounter = pageImages.length + pageVideos.length;

        const seedMessages = boundedHistory.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content ?? '',
        }));

        const task = new AgentTask({
          taskId: turnTaskId,
          conversationId,
          initialPrompt: effectiveQuestion,
          systemPrompt,
          seedMessages,
          tools: effectiveTools,
          skillRuntime: cat?.runtime ?? activeExplicitSkillRuntime,
          skillCatalogBlock: cat?.block,
          skillTools: cat?.tools ?? (activeExplicitSkillTools as unknown as typeof cat extends null ? never : NonNullable<typeof cat>['tools']),
          reflection: isolated ? false : 'on-mutation',
          overlay: isolated || readOnly ? 'never' : 'on-first-mutation',
          executorContext: {
            backgroundFromNtp: isNtpTab,
            protectedTabId: ntpTabId,
          },
          activeTabId: agentTabId,
          model: effectiveModel,
          slot: effectiveSlot,
          maxSteps: 60,
          abortSignal: signal,
          sink,
          checkpoint: false,
          skipInitialObservation: true,
          onTabControlled: (tid) => streams.lease(tid, conversationId),
        });

        if (signal.aborted) return;

        await task.start();

        const resolvedRunId = explicitRunId ?? cat?.runtime.activeRunId;
        if (resolvedRunId) {
          await finalizeRunWithTraceCount(resolvedRunId, {
            status: signal.aborted ? 'stopped' : 'done',
            outputPreview: (sinkState.accumulatedText || sinkState.completionSummary || '').trim(),
            taskId: turnTaskId,
          });
        }

        if (!signal.aborted) {
          let accumulatedContent = sinkState.accumulatedText;
          if (!accumulatedContent.trim()) {
            accumulatedContent =
              sinkState.completionSummary ||
              (sinkState.toolCallsRan
                ? 'Done! The action was executed on the page.'
                : 'No response received. Please try again.');
            emitSidecar({
              type: MSG.ASSISTANT_TOKEN,
              token: accumulatedContent,
              tabId: agentTabId,
            });
          }

          if (!isolated) {
            chatHistory.append(conversationId, [
              { role: 'user', content: userContent },
              { role: 'assistant', content: accumulatedContent },
            ]);
            await chatHistory.persistTurn(conversationId, effectiveQuestion, accumulatedContent);
          }
          appendTurn(agentTabId, {
            role: 'assistant',
            content: accumulatedContent,
            timestamp: Date.now(),
          });
          emitSidecar({
            type: MSG.ASSISTANT_DONE,
            content: accumulatedContent,
            tabId: agentTabId,
          });
        }
      } catch (err) {
        if (!signal.aborted) {
          log.error('Unhandled streaming error:', err);
          emitSidecar({
            type: MSG.ERROR,
            tabId: agentTabId,
            payload: { message: err instanceof Error ? err.message : String(err) },
          });
        }
      } finally {
        // A cancelled turn winds down after the user may have re-asked on the same conversation; it must
        // not release the newer stream's keepalive, inflight marker or tab leases.
        const superseded = streams.isActive(conversationId) && !streams.isCurrent(conversationId, signal);
        let freedTabs: number[] = [];
        if (!superseded) {
          releaseKeepalive(`chat:${conversationId}`);
          await clearInflight(conversationId).catch(() => {});
          freedTabs = streams.release(conversationId);
        }
        streams.finish(conversationId, signal);
        for (const tid of freedTabs) {
          stopOverlay(tid).catch(() => {});
          detachTabDebugger(tid).catch(() => {});
        }
      }
    })();

    return { ok: true, type: MSG.USER_ASK, question, conversationId, status: 'streaming_started' };

}
