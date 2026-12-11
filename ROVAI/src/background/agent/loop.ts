import { offerableTools } from '../llm/providers/capabilities';
import type Anthropic from '@anthropic-ai/sdk';
import { ConversationHistory } from './history';
import { ToolExecutor } from './executor';
import { AgentController, shouldStop, type ShouldStopResult } from './controller';
import { buildAgentSystemContext } from './planner';
import { saveCheckpoint, restoreCheckpoint, type CheckpointData } from './checkpoint';
import { AgentTraceCollector } from './trace';
import {
  type AgentEvent,
  type AgentTaskOptions,
  type AgentTaskStatus,
  type AgentStepTrace,
  type ToolCallPayload,
  type ToolResultPayload,
} from './types';
import { stream } from '../../shared/llm/stream';
import { BROWSER_TOOLS } from '../../shared/llm/tools';
import { mcpRegistry } from '../mcp/registry';
import { createScopedLogger } from '../../shared/logger';
import { broadcast as stateBroadcast, addTask, getTask } from '../state';
import { getMemoriesBlock } from '../../shared/storage/memories';
import { startOverlay, stopOverlay, updateStatus } from '../handlers/overlay';
import { notifyTaskDone } from '../notify';
import { captureVisibleTab } from '../capture/screenshot';
import { getSettings } from '../../shared/storage/settings';
import { taskTabTracker } from './task-tabs';
import {
  captureBrowserObservation,
  OBSERVE_AFTER_TOOLS,
} from './observation';
import { scopeTools, USE_SKILL, type SkillRuntime } from '../skills/runtime';

const log = createScopedLogger('agent/loop');

export interface StepOutput {
  assistantText: string;
  toolCalls: ToolCallPayload[];
  toolResults: ToolResultPayload[];
  completionVerified?: boolean;
}

interface AgentObservation {
  blocks: Anthropic.ContentBlockParam[];
  readSucceeded: boolean;
}

const PAGE_CONTROL_TOOLS = new Set([
  'browser_act',
  'browser_act_batch',
  'browser_navigate',
  'navigate',
  'open_page',
  'manage_tab',
  'close_tabs',
  'group_tabs',
]);

const PAGE_READ_TOOLS = new Set([
  'browser_read',
  'page_snapshot',
  'find_elements',
  'take_screenshot',
]);

const ACTION_PROMPT_RE =
  /\b(solve|click|submit|fill|type into|select|press|navigate|open|scroll|drag|automate|quiz|exam|test|find|search)\b|حل\s*(الاختبار|الامتحان|الكويز|الأسئلة|السؤال)|اضغط|دوس|املا|املأ|اكتب في|اختار|اختر|افتح\s*(موقع|صفحة|تاب)|روح\s*(لموقع|لصفحة)|كمل\s*(الاختبار|الامتحان|الكويز)|هات\s*لي|دوّر|دور\s*على|ابحث/i;

export class AgentTask {
  public taskId: string;
  public initialPrompt: string;
  public history: ConversationHistory;
  public sidecarTabId: number | null;
  public activeTabId: number | null;
  public controller: AgentController;
  public executor: ToolExecutor;
  public maxSteps: number;
  public currentStep: number;
  public status: AgentTaskStatus;
  public model?: string;
  public slot?: 'chat' | 'agent' | 'fast' | 'vision';
  public apiKey?: string;
  public baseURL?: string;
  public selectedText?: string;
  public activeTabUrl?: string;
  public traces: AgentStepTrace[] = [];
  private customSystemPrompt?: string;
  private seedMessages?: AgentTaskOptions['seedMessages'];
  private customTools?: Anthropic.Tool[];
  private conversationId?: string;
  private skillRuntime?: SkillRuntime;
  private skillCatalogBlock?: string;
  private skillTools?: Anthropic.Tool[];
  private reflectionMode: 'always' | 'on-mutation' | 'never';
  private usedMutatingTool = false;
  private consecutiveReflections = 0;
  private overlayMode: 'at-start' | 'on-first-mutation' | 'never';
  private executorContext: { backgroundFromNtp?: boolean; protectedTabId?: number };
  private sink?: (event: AgentEvent) => void;
  private checkpointEnabled: boolean;
  private skipInitialObservation: boolean;
  private onTabControlled?: (tabId: number) => boolean | Promise<boolean>;
  private overlayMounted = false;
  private textOnlyModel = false;
  private finalAssistantText = '';

  constructor(options: AgentTaskOptions) {
    this.taskId = options.taskId;
    this.initialPrompt = options.initialPrompt;
    this.history = new ConversationHistory(this.taskId);
    this.sidecarTabId = options.sidecarTabId ?? null;
    this.activeTabId = options.activeTabId ?? null;
    this.controller = new AgentController(options.abortSignal);
    this.customSystemPrompt = options.systemPrompt;
    this.seedMessages = options.seedMessages;
    this.customTools = options.tools;
    this.conversationId = options.conversationId;
    this.skillRuntime = options.skillRuntime;
    this.skillCatalogBlock = options.skillCatalogBlock;
    this.skillTools = options.skillTools;
    this.reflectionMode =
      options.reflection === false
        ? 'never'
        : options.reflection === 'on-mutation'
          ? 'on-mutation'
          : 'always';
    this.overlayMode = options.overlay ?? 'at-start';
    this.executorContext = options.executorContext ?? {};
    this.sink = options.sink;
    this.checkpointEnabled = options.checkpoint ?? true;
    this.skipInitialObservation = options.skipInitialObservation ?? false;
    this.onTabControlled = options.onTabControlled;
    const allowedSet = this.customTools ? new Set(this.customTools.map((t) => t.name)) : undefined;
    this.executor = new ToolExecutor(
      {
        taskId: this.taskId,
        sidecarTabId: this.sidecarTabId,
        activeTabId: this.activeTabId,
        ...this.executorContext,
      },
      allowedSet,
    );
    this.maxSteps = options.maxSteps ?? 30;
    this.currentStep = 0;
    this.status = 'idle';
    this.model = options.model;
    this.slot = options.slot;
    this.apiKey = options.apiKey;
    this.baseURL = options.baseURL;
    this.selectedText = options.selectedText;
    this.activeTabUrl = options.activeTabUrl;
  }

  public emit(event: AgentEvent): void {
    if (this.sink) {
      this.sink(event);
      return;
    }
    switch (event.type) {
      case 'token':
        this.broadcastToSidecar({ type: 'ASSISTANT_TOKEN', payload: { text: event.text, taskId: event.taskId } });
        break;
      case 'thinking':
        this.broadcastToSidecar({ type: 'ASSISTANT_THINKING', payload: { text: event.text, taskId: event.taskId } });
        break;
      case 'tool_call_start':
        this.broadcastToSidecar({
          type: 'TOOL_CALL_START',
          payload: { type: 'tool_use', id: event.id, name: event.name, input: event.input, taskId: event.taskId },
        });
        break;
      case 'tool_call':
        this.broadcastToSidecar({
          type: 'TOOL_CALL',
          payload: { id: event.id, name: event.name, args: event.args, taskId: event.taskId },
        });
        break;
      case 'tool_result':
        this.broadcastToSidecar({
          type: 'TOOL_RESULT',
          payload: { id: event.id, name: event.name, result: event.result, isError: event.isError, taskId: event.taskId },
        });
        break;
      case 'screenshot':
        this.broadcastToSidecar({
          type: 'BROWSER_TASK_PROGRESS_SCREENSHOT',
          payload: { taskId: event.taskId, dataUrl: event.dataUrl, step: event.step },
        });
        break;
      case 'skill_activated':
        this.broadcastToSidecar(event.event);
        break;
      case 'reflection_required':
        this.broadcastToSidecar({
          type: 'AGENT_REFLECTION_REQUIRED',
          payload: { taskId: event.taskId, reason: event.reason },
        });
        break;
      case 'pause':
        this.broadcastToSidecar({
          type: 'OVERLAY_TASK_STOP',
          payload: { taskId: event.taskId, is_paused: event.is_paused, ...(event.reason ? { reason: event.reason } : {}) },
        });
        break;
      case 'resume':
        this.broadcastToSidecar({ type: 'OVERLAY_TASK_RESUME', payload: { taskId: event.taskId } });
        break;
      case 'done':
        this.broadcastToSidecar({ type: 'AGENT_TASK_COMPLETED', payload: { taskId: event.taskId, status: event.status } });
        break;
      case 'error':
        this.broadcastToSidecar({ type: 'AGENT_TASK_FAILED', payload: { taskId: event.taskId, error: event.error } });
        break;
    }
  }

  public broadcastToSidecar(msg: unknown): void {
    stateBroadcast('sidecar', msg);
  }

  public broadcastToOverlay(msg: unknown): void {
    stateBroadcast('overlay', msg);
  }

  public async startOverlay(): Promise<void> {
    if (this.overlayMode === 'never') return;
    if (this.activeTabId !== null && this.activeTabId !== undefined) {
      try {
        this.overlayMounted = true;
        await startOverlay(this.activeTabId, {
          status: 'Starting agent...',
          isPaused: false,
        });
      } catch (err) {
        log.warn(`Failed to start overlay for tab ${this.activeTabId}:`, err);
      }
    }
  }

  public async stopOverlay(): Promise<void> {
    if (!this.overlayMounted && this.overlayMode !== 'at-start') return;
    if (this.activeTabId !== null && this.activeTabId !== undefined) {
      try {
        this.overlayMounted = false;
        await stopOverlay(this.activeTabId);
      } catch (err) {
        log.warn(`Failed to stop overlay for tab ${this.activeTabId}:`, err);
      }
    }
  }

  public getActiveSkill(): { slug: string; name: string } | null {
    const s = this.skillRuntime?.active;
    return s ? { slug: s.slug, name: s.name } : null;
  }

  public async buildSystemContext(): Promise<string> {
    const base =
      this.customSystemPrompt !== undefined
        ? this.customSystemPrompt
        : buildAgentSystemContext({
            activeTabUrl: this.activeTabUrl,
            selectedText: this.selectedText,
            tokensUsed: this.history.getTokenEstimate(),
            memoriesBlock: await getMemoriesBlock(),
          });
    return this.skillCatalogBlock ? `${base}${this.skillCatalogBlock}` : base;
  }

  private async captureAgentObservation(label: string): Promise<AgentObservation> {
    return captureBrowserObservation({
      label,
      tabIds: [this.activeTabId ?? -1, ...taskTabTracker.getTabs(this.taskId)],
      screenshotTabId: this.activeTabId,
      read: async () => {
        const read = await this.executor.executeTool(
          { id: `observation-${this.taskId}-${this.currentStep}-${Date.now()}`, name: 'browser_read', args: {} },
          { taskId: this.taskId, activeTabId: this.activeTabId, sidecarTabId: this.sidecarTabId },
        );
        return { ok: read.success && !read.isError, text: read.content };
      },
    });
  }

  private shouldObserveAfterTool(toolName: string): boolean {
    return OBSERVE_AFTER_TOOLS.has(toolName);
  }

  private async updateActiveTabFromToolResult(toolName: string, result: unknown): Promise<void> {
    if (!['browser_navigate', 'navigate', 'open_page'].includes(toolName)) return;
    if (!result || typeof result !== 'object') return;
    const tabId = (result as { tabId?: unknown }).tabId;
    if (typeof tabId !== 'number' || tabId <= 0 || tabId === this.activeTabId) return;
    // NTP background mode: the chat tab stays the agent's tab; background tabs
    // opened for the work must not take over focus, overlay or control.
    if (this.executorContext.backgroundFromNtp) return;

    const previousTabId = this.activeTabId;
    this.activeTabId = tabId;
    const allowedSet = this.customTools ? new Set(this.customTools.map((t) => t.name)) : undefined;
    this.executor = new ToolExecutor(
      {
        taskId: this.taskId,
        sidecarTabId: this.sidecarTabId,
        activeTabId: tabId,
        ...this.executorContext,
      },
      allowedSet,
    );

    // Keep the lock/visual status on the tab the agent actually moved to.
    if (previousTabId != null) await stopOverlay(previousTabId).catch(() => { });
    await startOverlay(tabId, { status: 'Loading page...', isPaused: this.controller.isPaused }).catch(() => { });
  }

  public async start(): Promise<AgentTaskStatus> {
    log.info(`Starting agent task [${this.taskId}]`, { prompt: this.initialPrompt });
    this.status = 'running';

    // Register in global SW state
    addTask(this.taskId, {
      taskId: this.taskId,
      status: 'running',
      startedAt: Date.now(),
      query: this.initialPrompt,
    });

    try {
      if (this.overlayMode === 'at-start') {
        await this.startOverlay();
      }

      // Seed initial prompt and system context
      if (this.history.messages.length === 0) {
        if (this.seedMessages && this.seedMessages.length > 0) {
          for (const m of this.seedMessages) {
            if (m.role === 'user') this.history.addUserMessage(m.content);
            else this.history.addAssistantMessage(m.content, []);
          }
        } else {
          this.history.addUserMessage(this.initialPrompt);
        }
      }
      this.history.addSystemMessage(await this.buildSystemContext());

      if (!this.skipInitialObservation) {
        // Send the agent a real initial tab state and screenshot before
        // the first decision; do not make the model guess from the URL alone.
        const initialObservation = await this.captureAgentObservation(
          'Initial browser state — inspect this before choosing the first action.',
        );
        this.history.addUserMessage(initialObservation.blocks);
      }

      if (this.checkpointEnabled) await this.checkpoint();

      while (this.currentStep < this.maxSteps && !this.controller.isAborted) {
        // Wait if user paused the task
        await this.controller.waitIfPaused();
        if (this.controller.isAborted) {
          break;
        }

        const stepResult = await this.runStep();
        if (stepResult.assistantText) {
          this.finalAssistantText = stepResult.assistantText;
        }
        if (this.checkpointEnabled) await this.checkpoint();
        if (this.overlayMode === 'at-start' || this.overlayMounted) {
          void this.emitProgressScreenshot();
        }

        const decision = this.shouldStop(stepResult);
        if (decision.reason === 'missing_completion') {
          this.consecutiveReflections += 1;
          if (this.consecutiveReflections > 2) {
            log.warn(`Agent task [${this.taskId}] stopping after ${this.consecutiveReflections} consecutive reflection nudges.`);
            break;
          }
          this.history.addUserMessage(
            'AGENT_REFLECTION_REQUIRED: You ended your turn with conversational text, but this browser task is in progress and not finished. Execute a browser action tool or call `task_complete`.',
          );
          this.emit({
            type: 'reflection_required',
            taskId: this.taskId,
            reason: 'The task has not produced a verified task_complete result; inspect the latest browser state and continue or recover.',
          });
        } else {
          this.consecutiveReflections = 0;
        }
        if (decision.shouldStop) {
          log.info(`Agent task [${this.taskId}] stopping. Reason: ${decision.reason}`);
          break;
        }
      }

      if (this.controller.isAborted) {
        this.status = 'error';
      } else {
        this.status = 'done';
      }

      const taskRecord = getTask(this.taskId);
      if (taskRecord) {
        taskRecord.status = this.status === 'done' ? 'complete' : 'failed';
      }

      this.emit({
        type: 'done',
        taskId: this.taskId,
        status: this.status,
        text: this.finalAssistantText,
      });
      notifyTaskDone({
        taskId: this.taskId,
        title: this.status === 'done' ? 'ROVAI task finished' : 'ROVAI task stopped',
        body: this.initialPrompt,
        ok: this.status === 'done',
      });

      return this.status;
    } catch (err) {
      this.status = 'error';
      log.error(`Fatal error in agent loop for [${this.taskId}]:`, err);

      const taskRecord = getTask(this.taskId);
      if (taskRecord) {
        taskRecord.status = 'failed';
      }

      this.emit({
        type: 'error',
        taskId: this.taskId,
        error: err instanceof Error ? err.message : String(err),
      });
      notifyTaskDone({
        taskId: this.taskId,
        title: 'ROVAI task failed',
        body: err instanceof Error ? err.message : String(err),
        ok: false,
      });

      throw err;
    } finally {
      await this.stopOverlay();
      taskTabTracker.cleanup(this.taskId);
    }
  }

  public async runStep(): Promise<StepOutput> {
    this.currentStep++;
    log.info(`[${this.taskId}] Running step ${this.currentStep}/${this.maxSteps}`);

    let assistantText = '';
    let thinkingText = '';
    const toolUses: Anthropic.ToolUseBlock[] = [];

    // Built-in tools plus any tools federated from connected MCP servers, or customTools if specified.
    const baseTools = this.customTools
      ? this.customTools
      : (() => {
        const mcpTools = mcpRegistry.toolDefs();
        return mcpTools.length > 0 ? [...BROWSER_TOOLS, ...mcpTools] : BROWSER_TOOLS;
      })();
    const allTools = this.skillTools?.length ? [...baseTools, ...this.skillTools] : baseTools;
    // Never offer a tool whose capability (e.g. image generation) has no provider behind it.
    const offerable = await offerableTools(allTools);
    const tools = scopeTools(this.skillRuntime?.active ?? null, offerable);
    const stepAllowedTools = new Set(tools.map((t) => t.name));

    // Keep history within context budget on long multi-step runs (strips old screenshots first).
    this.history.trim(100_000);

    // Call LLM — if the provider rejects vision/image blocks (e.g. text-only model after
    // a browser_act screenshot observation), strip images once and retry seamlessly.
    const runStream = () =>
      stream({
        apiKey: this.apiKey,
        baseURL: this.baseURL,
        model: this.model,
        slot: this.slot ?? 'agent',
        messages: this.history.toAnthropicMessages(),
        systemPrompt: this.history.getSystemMessage(),
        tools,
        signal: this.controller.signal,
        onToken: (text) => {
          assistantText += text;
          this.emit({ type: 'token', text, taskId: this.taskId });
        },
        onThinking: (text) => {
          thinkingText += text;
          this.emit({ type: 'thinking', text, taskId: this.taskId });
        },
        onToolUse: (toolUse) => {
          toolUses.push(toolUse);
          this.emit({
            type: 'tool_call_start',
            id: toolUse.id,
            name: toolUse.name,
            input: toolUse.input,
            taskId: this.taskId,
          });
        },
      });

    let response;
    try {
      response = await runStream();
    } catch (streamErr) {
      if (!this.controller.isAborted && !assistantText && toolUses.length === 0 && this.history.stripImages()) {
        log.warn('LLM rejected request containing observation images; retrying in text-only mode', streamErr);
        this.textOnlyModel = true;
        response = await runStream();
      } else {
        throw streamErr;
      }
    }

    // Ensure all tool uses from final message are recorded
    if (response.content) {
      for (const block of response.content) {
        if (block.type === 'tool_use') {
          if (!toolUses.some((tu) => tu.id === block.id)) {
            toolUses.push(block);
          }
        }
      }
    }

    // Convert tool uses to internal payload format
    const toolCalls: ToolCallPayload[] = toolUses.map((tu) => ({
      id: tu.id,
      name: tu.name,
      args: (tu.input as Record<string, unknown>) || {},
    }));

    // Record assistant message into conversation history
    this.history.addAssistantMessage(response.content, toolCalls);

    const toolResults: ToolResultPayload[] = [];
    const followUpObservation: Anthropic.ContentBlockParam[] = [];
    let completionVerified = false;

    // Execute tool calls sequentially
    if (toolCalls.length > 0) {
      for (let i = 0; i < toolCalls.length; i++) {
        const tc = toolCalls[i];
        await this.controller.waitIfPaused();
        if (this.controller.isAborted) {
          // Close out any remaining tool_use blocks so history stays balanced for Anthropic API.
          for (let j = i; j < toolCalls.length; j++) {
            this.history.addToolResult(toolCalls[j].id, 'Tool execution aborted by user.', true);
          }
          break;
        }

        this.emit({
          type: 'tool_call',
          id: tc.id,
          name: tc.name,
          args: tc.args,
          taskId: this.taskId,
        });

        if (
          PAGE_CONTROL_TOOLS.has(tc.name) ||
          (PAGE_READ_TOOLS.has(tc.name) && ACTION_PROMPT_RE.test(this.initialPrompt))
        ) {
          this.usedMutatingTool = true;
        }
        if (
          (PAGE_CONTROL_TOOLS.has(tc.name) ||
            (PAGE_READ_TOOLS.has(tc.name) && ACTION_PROMPT_RE.test(this.initialPrompt))) &&
          this.activeTabId != null
        ) {
          if (PAGE_CONTROL_TOOLS.has(tc.name) && this.onTabControlled) {
            const leased = await this.onTabControlled(this.activeTabId);
            if (!leased) {
              const busyMsg = 'Tab is controlled by another chat (tab-busy). Wait or stop the other chat.';
              this.history.addToolResult(tc.id, busyMsg, true);
              const busyPayload: ToolResultPayload = {
                id: tc.id,
                name: tc.name,
                result: { ok: false, error: 'Tab is controlled by another chat' },
                isError: true,
              };
              toolResults.push(busyPayload);
              this.emit({ type: 'tool_result', ...busyPayload, taskId: this.taskId });
              continue;
            }
          }
          if (this.overlayMode === 'on-first-mutation' && !this.overlayMounted) {
            await this.startOverlay();
          }
        }

        const execution = await this.executor.executeTool(tc, {
          taskId: this.taskId,
          activeTabId: this.activeTabId,
          sidecarTabId: this.sidecarTabId,
          allowedTools: stepAllowedTools,
          skillRuntime: this.skillRuntime,
          conversationId: this.conversationId,
          abortSignal: this.controller.signal,
          onSkillActivated: (ev) => this.emit({ type: 'skill_activated', event: ev, taskId: this.taskId }),
          ...this.executorContext,
        });
        if (tc.name === USE_SKILL && this.skillRuntime?.active?.model) {
          this.model = this.skillRuntime.active.model;
        }
        await this.updateActiveTabFromToolResult(tc.name, execution.rawResult);

        let toolContent = execution.content;
        let verifiedResult = execution.rawResult;
        let completionRejected = false;
        if (this.shouldObserveAfterTool(tc.name)) {
          const observation = await this.captureAgentObservation(
            `State after ${tc.name} — use this result to decide the next step; do not assume the action succeeded.`,
          );
          const observationText = observation.blocks
            .filter((block): block is Anthropic.TextBlockParam => block.type === 'text')
            .map((block) => block.text)
            .join('\n');
          if (observationText) {
            toolContent += `\n\n${observationText}\nVerified page read: ${observation.readSucceeded ? 'yes' : 'no'}`;
            if (verifiedResult && typeof verifiedResult === 'object') {
              verifiedResult = { ...(verifiedResult as Record<string, unknown>), verified: observation.readSucceeded };
            }
          }
          if (tc.name === 'task_complete') {
            const report = execution.rawResult as { complete?: unknown; success?: unknown } | undefined;
            if (
              !execution.isError &&
              Boolean(report?.complete) &&
              (report?.success === false || observation.readSucceeded)
            ) {
              completionVerified = true;
            } else {
              completionRejected = true;
              toolContent +=
                '\n\nCompletion NOT accepted: the post-completion page state could not be verified. Read the page again, finish any remaining work, then call `task_complete` once verification succeeds.';
            }
          }
          followUpObservation.push(...observation.blocks.filter((block) => block.type === 'image'));
        }

        const stepIsError = Boolean(execution.isError || completionRejected);
        this.history.addToolResult(tc.id, toolContent, stepIsError);

        const resultPayload: ToolResultPayload = {
          id: tc.id,
          name: tc.name,
          result: verifiedResult ?? execution.content,
          isError: execution.isError,
        };
        toolResults.push(resultPayload);

        this.emit({
          type: 'tool_result',
          ...resultPayload,
          taskId: this.taskId,
        });
      }
    }

    // Images are merged into the user turn after all tool_result blocks (skipped for text-only models).
    if (!this.textOnlyModel && followUpObservation.length > 0) {
      this.history.addUserMessage([
        { type: 'text', text: 'Visual browser state after the requested actions:' },
        ...followUpObservation,
      ]);
    }

    const stepTrace: AgentStepTrace = {
      stepNumber: this.currentStep,
      timestamp: Date.now(),
      assistantText: assistantText || undefined,
      thinking: thinkingText || undefined,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      toolResults: toolResults.length > 0 ? toolResults : undefined,
      tokensEstimated: this.history.getTokenEstimate(),
    };

    this.traces.push(stepTrace);
    await AgentTraceCollector.recordStep(this.taskId, stepTrace);

    return { assistantText, toolCalls, toolResults, completionVerified };
  }

  // Live progress frame for the sidecar.
  // Small JPEG, pref-gated, never persisted (sidecar keeps only the latest).
  private screenshotsEnabled: boolean | null = null;
  private async emitProgressScreenshot(): Promise<void> {
    if (this.activeTabId == null) return;
    if (this.screenshotsEnabled === null) {
      const prefs = await getSettings().catch(() => null);
      this.screenshotsEnabled = prefs?.agentProgressScreenshots ?? true;
    }
    if (!this.screenshotsEnabled) return;
    try {
      const dataUrl = await captureVisibleTab(this.activeTabId, { format: 'jpeg', quality: 40 });
      this.emit({
        type: 'screenshot',
        taskId: this.taskId,
        dataUrl,
        step: this.currentStep,
      });
    } catch {
      /* capture failed — non-fatal */
    }
  }

  public shouldStop(stepResult: StepOutput): ShouldStopResult {
    // Only catch explicit tool-use refusals (never normal explanation openings like "Let me explain" or "سأقوم بشرح").
    const trimmedText = stepResult.assistantText.trim();
    const isRefusalOrIntent =
      /cannot directly (click|interact|control|submit|solve)|don't have the ability to (click|interact|control|browse)|can't click|as an ai.{0,40}(cannot|can't) (click|interact|control|solve)|لا أستطيع (النقر|الضغط|التفاعل|التحكم|حل الاختبار)|مش هقدر (أضغط|أتفاعل|أتحكم|أحل الاختبار)|دوري أساعدك تفهم مش أحل/i.test(
        trimmedText,
      );
    // If the model already executed actions and just delivered a complete, substantive final answer
    // to the user (rather than a short "let me check..." stall), accept it and stop immediately
    // instead of keeping the spinner + Stop button stuck waiting for a redundant task_complete call.
    const isShortStall =
      trimmedText.length < 90 &&
      // Not `\b`: it is ASCII-only, so it never matched after an Arabic word.
      /^(دلوقتي\s+)?(let me|i'll|i will|now i|checking|searching|clicking|خليني|هفتح|هدور|هبحث|هضغط|هدوس|هكتب|هختار|هقرا|سأقوم|جاري)(?![\p{L}\p{N}])/iu.test(trimmedText);
    const hasSubstantiveFinalAnswer =
      stepResult.toolCalls.length === 0 &&
      this.currentStep > 1 &&
      trimmedText.length >= 6 &&
      !isRefusalOrIntent &&
      !isShortStall;
    const requiresExplicit =
      this.reflectionMode === 'always'
        ? true
        : this.reflectionMode === 'on-mutation'
          ? (this.usedMutatingTool && !hasSubstantiveFinalAnswer) || (this.currentStep === 1 && isRefusalOrIntent)
          : false;
    return shouldStop({
      currentStep: this.currentStep,
      maxSteps: this.maxSteps,
      isAborted: this.controller.isAborted,
      hasToolCalls: stepResult.toolCalls.length > 0,
      toolNames: stepResult.toolCalls.map((t) => t.name),
      assistantText: stepResult.assistantText,
      completionVerified: stepResult.completionVerified,
      requiresExplicitCompletion: requiresExplicit,
      hasFatalError: this.status === 'error',
    });
  }

  public pause(): void {
    if (this.status !== 'running') return;
    this.status = 'paused';
    this.controller.pause();

    const taskRecord = getTask(this.taskId);
    if (taskRecord) taskRecord.status = 'paused';

    if (this.activeTabId !== null && this.activeTabId !== undefined) {
      updateStatus(this.activeTabId, 'Paused').catch(() => { });
    }

    this.emit({
      type: 'pause',
      taskId: this.taskId,
      is_paused: true,
    });
    this.broadcastToOverlay({
      type: 'OVERLAY_TASK_STOP',
      payload: { taskId: this.taskId, is_paused: true },
    });

    // "Take Control": the user gets the page back while we're paused —
    // lift the input barrier on the active tab.
    if (this.activeTabId != null && typeof chrome !== 'undefined' && chrome.tabs?.sendMessage) {
      chrome.tabs.sendMessage(this.activeTabId, { type: 'STOP_BLOCKING' }).catch(() => { });
    }
  }

  public resume(): void {
    if (this.status !== 'paused') return;
    this.status = 'running';
    this.controller.resume();

    const taskRecord = getTask(this.taskId);
    if (taskRecord) taskRecord.status = 'running';

    if (this.activeTabId !== null && this.activeTabId !== undefined) {
      updateStatus(this.activeTabId, 'Resuming...').catch(() => { });
    }

    this.emit({
      type: 'resume',
      taskId: this.taskId,
    });
    this.broadcastToOverlay({
      type: 'OVERLAY_TASK_RESUME',
      payload: { taskId: this.taskId },
    });

    // Back to agent control — re-engage the input barrier.
    if (this.activeTabId != null && typeof chrome !== 'undefined' && chrome.tabs?.sendMessage) {
      chrome.tabs.sendMessage(this.activeTabId, { type: 'START_BLOCKING' }).catch(() => { });
    }
  }

  public abort(reason?: string): void {
    this.status = 'error';
    this.controller.abort(reason);

    const taskRecord = getTask(this.taskId);
    if (taskRecord) taskRecord.status = 'failed';

    this.emit({
      type: 'pause',
      taskId: this.taskId,
      is_paused: false,
      reason,
    });

    taskTabTracker.onTaskAbort(this.taskId).catch(() => { });
  }

  public async checkpoint(): Promise<void> {
    const data: CheckpointData = {
      taskId: this.taskId,
      status: this.status,
      currentStep: this.currentStep,
      maxSteps: this.maxSteps,
      initialPrompt: this.initialPrompt,
      messages: this.history.toAnthropicMessages(),
      traces: this.traces,
      savedAt: Date.now(),
      sidecarTabId: this.sidecarTabId,
      activeTabId: this.activeTabId,
      activeTabUrl: this.activeTabUrl,
      selectedText: this.selectedText,
    };
    await saveCheckpoint(data);
  }

  public static async restore(
    taskId: string,
    overrides: Partial<AgentTaskOptions> = {},
  ): Promise<AgentTask | null> {
    const saved = await restoreCheckpoint(taskId);
    if (!saved) {
      return null;
    }

    const task = new AgentTask({
      taskId: saved.taskId,
      initialPrompt: saved.initialPrompt,
      sidecarTabId: overrides.sidecarTabId ?? saved.sidecarTabId,
      activeTabId: overrides.activeTabId ?? saved.activeTabId,
      maxSteps: overrides.maxSteps ?? saved.maxSteps,
      model: overrides.model,
      slot: overrides.slot,
      apiKey: overrides.apiKey,
      baseURL: overrides.baseURL,
      activeTabUrl: overrides.activeTabUrl ?? saved.activeTabUrl,
      selectedText: overrides.selectedText ?? saved.selectedText,
      ...overrides,
    });

    task.currentStep = saved.currentStep;
    task.traces = saved.traces || [];
    task.history = new ConversationHistory(saved.taskId, saved.messages);

    return task;
  }
}
