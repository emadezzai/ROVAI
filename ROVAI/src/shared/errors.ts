export class NetworkError extends Error {
  constructor(msg = 'Network error') {
    super(msg);
    this.name = 'NetworkError';
  }
}

export class RateLimitError extends Error {
  public retryAfter?: number;
  constructor(retryAfter?: number) {
    super('Rate limit exceeded');
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}

export class AuthError extends Error {
  constructor(msg = 'Authentication required') {
    super(msg);
    this.name = 'AuthError';
  }
}

export class QuotaExceededError extends Error {
  public feature: string;
  constructor(feature: string) {
    super(`Quota exceeded for ${feature}`);
    this.name = 'QuotaExceededError';
    this.feature = feature;
  }
}

export class ToolError extends Error {
  public toolName: string;
  public originalError?: Error;
  constructor(toolName: string, originalError?: Error) {
    super(`Tool ${toolName} failed: ${originalError?.message || 'Unknown error'}`);
    this.name = 'ToolError';
    this.toolName = toolName;
    this.originalError = originalError;
  }
}

export interface RetryOptions {
  maxRetries?: number;
  initialDelayMs?: number;
  backoffFactor?: number;
  isRetryable?: (err: unknown) => boolean;
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  let delay = options.initialDelayMs ?? 50;
  const backoff = options.backoffFactor ?? 2;

  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      return await operation();
    } catch (err) {
      attempt++;
      const isRetryable = options.isRetryable ? options.isRetryable(err) : true;
      if (attempt >= maxRetries || !isRetryable) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= backoff;
    }
  }
  throw new Error('Retries exhausted');
}

