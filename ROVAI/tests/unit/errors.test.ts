import { describe, it, expect } from 'vitest';
import {
  NetworkError,
  RateLimitError,
  AuthError,
  QuotaExceededError,
  ToolError,
  withRetry,
} from '../../src/shared/errors';

describe('21.T6 — File test: errors', () => {
  it('instantiates NetworkError with default and custom messages', () => {
    const defaultErr = new NetworkError();
    expect(defaultErr.name).toBe('NetworkError');
    expect(defaultErr.message).toBe('Network error');
    expect(defaultErr instanceof Error).toBe(true);

    const customErr = new NetworkError('Failed to connect to gateway');
    expect(customErr.message).toBe('Failed to connect to gateway');
  });

  it('instantiates RateLimitError with retryAfter', () => {
    const err = new RateLimitError(30);
    expect(err.name).toBe('RateLimitError');
    expect(err.message).toBe('Rate limit exceeded');
    expect(err.retryAfter).toBe(30);
    expect(err instanceof Error).toBe(true);
  });

  it('instantiates AuthError', () => {
    const err = new AuthError('Token expired');
    expect(err.name).toBe('AuthError');
    expect(err.message).toBe('Token expired');
    expect(err instanceof Error).toBe(true);
  });

  it('instantiates QuotaExceededError with feature name', () => {
    const err = new QuotaExceededError('computerUse');
    expect(err.name).toBe('QuotaExceededError');
    expect(err.message).toBe('Quota exceeded for computerUse');
    expect(err.feature).toBe('computerUse');
  });

  it('instantiates ToolError with toolName and underlying error', () => {
    const subErr = new Error('DOM selector not found');
    const err = new ToolError('clickElement', subErr);
    expect(err.name).toBe('ToolError');
    expect(err.message).toBe('Tool clickElement failed: DOM selector not found');
    expect(err.toolName).toBe('clickElement');
    expect(err.originalError).toBe(subErr);
  });

  it('withRetry retries on failure and succeeds if subsequent attempt passes', async () => {
    let callCount = 0;
    const result = await withRetry(
      async () => {
        callCount++;
        if (callCount < 3) {
          throw new NetworkError('Transient disconnect');
        }
        return 'success';
      },
      { maxRetries: 3, initialDelayMs: 5 },
    );

    expect(result).toBe('success');
    expect(callCount).toBe(3);
  });
});
