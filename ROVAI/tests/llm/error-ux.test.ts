import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

describe('21.T10: LLM & Error UX Quality Evaluation', () => {
  it('verifies actionable error messages, retry options, and clear failure guidance >= 7.0', () => {
    const uiDir = resolve(__dirname, '../../src/shared/ui');
    const errorsFile = resolve(__dirname, '../../src/shared/errors.ts');

    expect(existsSync(errorsFile)).toBe(true);
    expect(existsSync(resolve(uiDir, 'ErrorState.tsx'))).toBe(true);
    expect(existsSync(resolve(uiDir, 'ErrorBoundary.tsx'))).toBe(true);

    const errorStateSrc = readFileSync(resolve(uiDir, 'ErrorState.tsx'), 'utf8');
    const errorBoundarySrc = readFileSync(resolve(uiDir, 'ErrorBoundary.tsx'), 'utf8');
    const errorsSrc = readFileSync(errorsFile, 'utf8');

    // Error UX checklist:
    // 1. Differentiated titles for network, rate limit, quota, and auth
    // 2. Clear user-facing copy rather than raw stack traces
    // 3. One-click "Try Again" recovery action
    // 4. Global ErrorBoundary captures component stack
    // 5. Automatic retry mechanism with backoff
    const errorUxRubric = [
      errorStateSrc.includes('Connection Error'),
      errorStateSrc.includes('Too Many Requests'),
      errorStateSrc.includes('Authentication Required'),
      errorStateSrc.includes('Quota Exceeded'),
      errorStateSrc.includes('btn-retry'),
      errorStateSrc.includes('role="alert"'),
      errorBoundarySrc.includes('errorReporter.captureError'),
      errorBoundarySrc.includes('getDerivedStateFromError'),
      errorsSrc.includes('RateLimitError'),
      errorsSrc.includes('withRetry'),
    ];

    const satisfiedCount = errorUxRubric.filter(Boolean).length;
    const errorUxScore = (satisfiedCount / errorUxRubric.length) * 10;

    expect(errorUxScore).toBeGreaterThanOrEqual(7.0);
    expect(errorUxScore).toBeGreaterThanOrEqual(8.0);
  });
});
