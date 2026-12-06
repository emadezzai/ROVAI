import { execute, get as getTool } from '../tools/registry';
import { createToolContext, type ToolContextOptions } from '../tools/context';
import { mcpRegistry } from '../mcp/registry';
import { actionToStatus, type ToolCallPayload } from './types';
import { formatObservation, type FormattedObservation } from './observer';
import { createScopedLogger } from '../../shared/logger';
import { AgentController } from './controller';
import {
  READ_SKILL_FILE,
  SKILL_OUTPUT,
  USE_SKILL,
  type SkillActivatedEvent,
  type SkillRuntime,
} from '../skills/runtime';
import { isPreApproved, requestApproval } from '../skills/approval';
import { toolClass } from '../skills/mcp-requirements';

const log = createScopedLogger('agent/executor');

export interface ExecuteToolOptions extends ToolContextOptions {
  allowedTools?: Set<string>;
  skillRuntime?: SkillRuntime;
  conversationId?: string;
  abortSignal?: AbortSignal;
  trigger?: 'chat' | 'agent' | 'schedule';
  onSkillActivated?: (event: SkillActivatedEvent) => void;
}

export interface ExecutionResult extends FormattedObservation {
  id: string;
  name: string;
  rawResult?: unknown;
}

export class ToolExecutor {
  private defaultContextOptions: ToolContextOptions;
  private allowedTools?: Set<string>;

  constructor(defaultContextOptions: ToolContextOptions = {}, allowedTools?: Set<string>) {
    this.defaultContextOptions = defaultContextOptions;
    this.allowedTools = allowedTools;
  }

  public async executeTool(
    toolCall: ToolCallPayload,
    contextOptions?: ExecuteToolOptions,
  ): Promise<ExecutionResult> {
    const { id, name, args } = toolCall;
    const effectiveAllowed = contextOptions?.allowedTools ?? this.allowedTools;
    if (effectiveAllowed && !effectiveAllowed.has(name)) {
      const msg = `Tool "${name}" is not permitted in this mode.`;
      return {
        id,
        name,
        rawResult: undefined,
        ...formatObservation(name, null, new Error(msg)),
      };
    }
    const mergedOpts = { ...this.defaultContextOptions, ...contextOptions };
    const ctx = createToolContext(mergedOpts);

    const statusText = actionToStatus(name, args);
    try {
      // Notify both sidecar and overlay
      ctx.broadcast({
        type: 'OVERLAY_TASK_STATUS_UPDATE',
        payload: { status: statusText, toolName: name, toolId: id },
      });
      ctx.broadcast({
        type: 'ACTION_STARTED',
        payload: { taskId: ctx.taskId, toolId: id, toolName: name, args },
      });
      await ctx.updateStatus(statusText);
    } catch (e) {
      log.warn(`Failed to update status for tool ${name}:`, e);
    }

    try {
      log.info(`Executing tool [${name}] with ID ${id}`, args);
      // MCP-federated tools (mcp__<slug>__<tool>) have no local registry handler.
      const operation = async () =>
        name === USE_SKILL
          ? contextOptions?.skillRuntime
            ? await contextOptions.skillRuntime.use(
                (args ?? {}) as { slug: string; reason?: string },
                {
                  conversationId: contextOptions.conversationId,
                  taskId: ctx.taskId,
                  emit: (ev) => contextOptions.onSkillActivated?.(ev),
                },
              )
            : (() => {
                throw new Error('Skill runtime is not available.');
              })()
          : name === READ_SKILL_FILE
            ? contextOptions?.skillRuntime?.active
              ? await contextOptions.skillRuntime.readFile((args ?? {}) as { path: string })
              : (() => {
                  throw new Error(`Unknown tool: ${READ_SKILL_FILE}`);
                })()
          : name === SKILL_OUTPUT
            ? contextOptions?.skillRuntime?.submitOutput
              ? await contextOptions.skillRuntime.submitOutput(args, {
                  conversationId: contextOptions.conversationId,
                })
              : (() => {
                  throw new Error(`Unknown tool: ${SKILL_OUTPUT}`);
                })()
          : name === 'spawn_subagent'
          ? await (await import('../handlers/agent')).spawnSubagent((args ?? {}) as Record<string, unknown>)
          : name === 'cancel_subagent'
            ? (await import('../handlers/agent')).cancelSubagent(String((args as Record<string, unknown>)?.taskId || ''), String((args as Record<string, unknown>)?.reason || 'Subagent cancelled'))
          : name.startsWith('mcp__') && !getTool(name)
            ? await (async () => {
                const callArgs = (args ?? {}) as Record<string, unknown>;
                const activeSkill = contextOptions?.skillRuntime?.active;
                if (activeSkill) {
                  const meta = mcpRegistry.toolMeta(name);
                  const parts = /^mcp__[^_]+__(.+)$/.exec(name);
                  const rawToolName = parts?.[1] ?? name;
                  const declaredEntry = (activeSkill.requires?.mcp ?? [])
                    .flatMap((m) => m.tools ?? [])
                    .find((t) => t.name === rawToolName);
                  const cls = toolClass(declaredEntry?.class, rawToolName, meta?.annotations);
                  if (cls === 'write' && !(await isPreApproved(activeSkill.id, name))) {
                    const decision = await requestApproval({
                      conversationId: contextOptions.conversationId,
                      skillId: activeSkill.id,
                      toolName: name,
                      title: `Allow ${rawToolName}?`,
                      fields: Object.entries(callArgs).map(([label, v]) => ({
                        label,
                        value: typeof v === 'string' ? v : JSON.stringify(v),
                      })),
                      allowRemember: true,
                      signal: contextOptions.abortSignal,
                    });
                    if (decision.choice === 'skip') {
                      return 'User declined';
                    }
                    if (decision.choice === 'stop') {
                      throw new Error('Aborted by user');
                    }
                  }
                }
                return await mcpRegistry.callTool(name, callArgs);
              })()
            : await execute(name, args, ctx);
      const retryable = /^(browser_read|browser_get_url_content|get_url_content|get_page_html|find_elements|page_snapshot|take_snapshot|take_screenshot|search_)/.test(name);
      const TOOL_TIMEOUT_MS = 45_000;
      const runWithTimeout = async () => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          return await Promise.race([
            retryable ? AgentController.withRetry(operation, 2, 500, contextOptions?.abortSignal) : operation(),
            new Promise<never>((_, reject) => {
              timer = setTimeout(
                () => reject(new Error(`Tool "${name}" timed out after ${TOOL_TIMEOUT_MS / 1000}s`)),
                TOOL_TIMEOUT_MS,
              );
            }),
          ]);
        } finally {
          if (timer !== undefined) clearTimeout(timer);
        }
      };
      const rawResult = await runWithTimeout();
      const observation = formatObservation(name, rawResult);

      ctx.broadcast({
        type: 'ACTION_COMPLETED',
        payload: { taskId: ctx.taskId, toolId: id, toolName: name, result: rawResult, verified: false },
      });
      return {
        id,
        name,
        rawResult,
        ...observation,
      };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      log.error(`Tool execution failed for [${name}] (${id}):`, errorMsg);
      const observation = formatObservation(name, null, err instanceof Error ? err : new Error(errorMsg));
      ctx.broadcast({
        type: 'ACTION_FAILED',
        payload: { taskId: ctx.taskId, toolId: id, toolName: name, error: errorMsg },
      });

      return {
        id,
        name,
        rawResult: undefined,
        ...observation,
      };
    }
  }
}
