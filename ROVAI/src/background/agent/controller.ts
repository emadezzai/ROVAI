import { createScopedLogger } from '../../shared/logger';

const log = createScopedLogger('agent/controller');

export interface ShouldStopInput {
  currentStep: number;
  maxSteps: number;
  isAborted: boolean;
  hasToolCalls: boolean;
  toolNames?: string[];
  assistantText?: string;
  completionVerified?: boolean;
  requiresExplicitCompletion?: boolean;
  hasFatalError?: boolean;
}

export interface ShouldStopResult {
  shouldStop: boolean;
  reason?: 'max_steps' | 'aborted' | 'task_complete_tool' | 'no_tool_calls' | 'missing_completion' | 'fatal_error';
}

export function shouldStop(input: ShouldStopInput): ShouldStopResult {
  if (input.isAborted) {
    return { shouldStop: true, reason: 'aborted' };
  }

  if (input.hasFatalError) {
    return { shouldStop: true, reason: 'fatal_error' };
  }

  if (input.currentStep >= input.maxSteps) {
    return { shouldStop: true, reason: 'max_steps' };
  }

  // If a tool like task_complete or finish_task was explicitly called
  if (input.toolNames && input.toolNames.some((t) => t === 'task_complete' || t === 'finish_task')) {
    if (!input.requiresExplicitCompletion || input.completionVerified) {
      return { shouldStop: true, reason: 'task_complete_tool' };
    }
    return { shouldStop: false, reason: 'missing_completion' };
  }

  // Browser-control tasks must explicitly complete after verification. A plain
  // assistant paragraph is a reflection turn, not proof that the task finished.
  if (!input.hasToolCalls) {
    if (input.requiresExplicitCompletion) return { shouldStop: false, reason: 'missing_completion' };
    return { shouldStop: true, reason: 'no_tool_calls' };
  }

  return { shouldStop: false };
}

export class AgentController {
  private abortController: AbortController;
  private isPausedState = false;
  private resumeResolver: (() => void) | null = null;

  constructor(externalSignal?: AbortSignal) {
    this.abortController = new AbortController();

    if (externalSignal) {
      if (externalSignal.aborted) {
        this.abortController.abort();
      } else {
        externalSignal.addEventListener('abort', () => this.abortController.abort(), { once: true });
      }
    }
  }

  public get signal(): AbortSignal {
    return this.abortController.signal;
  }

  public get isAborted(): boolean {
    return this.abortController.signal.aborted;
  }

  public get isPaused(): boolean {
    return this.isPausedState;
  }

  public pause(): void {
    if (this.isPausedState) return;
    log.info('Task paused');
    this.isPausedState = true;
  }

  public resume(): void {
    if (!this.isPausedState) return;
    log.info('Task resumed');
    this.isPausedState = false;
    if (this.resumeResolver) {
      this.resumeResolver();
      this.resumeResolver = null;
    }
  }

  public abort(reason?: string): void {
    if (this.isAborted) return;
    log.info('Task abort requested', reason);
    this.abortController.abort(reason);
    if (this.resumeResolver) {
      this.resumeResolver();
      this.resumeResolver = null;
    }
  }

  public async waitIfPaused(): Promise<void> {
    if (!this.isPausedState || this.isAborted) {
      return;
    }

    log.debug('Waiting for resume...');
    await new Promise<void>((resolve) => {
      this.resumeResolver = resolve;

      // Unblock immediately if aborted while paused
      this.abortController.signal.addEventListener(
        'abort',
        () => {
          if (this.resumeResolver) {
            this.resumeResolver();
            this.resumeResolver = null;
          }
        },
        { once: true },
      );
    });
  }

  public static async withRetry<T>(
    operation: () => Promise<T>,
    maxRetries = 2,
    baseDelayMs = 400,
    signal?: AbortSignal,
  ): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (signal?.aborted) {
        throw new Error('Operation aborted');
      }
      try {
        return await operation();
      } catch (err) {
        lastError = err;
        if (attempt === maxRetries || signal?.aborted) {
          break;
        }
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((res) => setTimeout(res, delay));
      }
    }
    throw lastError;
  }
}
