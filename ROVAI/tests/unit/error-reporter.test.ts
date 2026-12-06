import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ErrorReporter } from '../../src/shared/analytics/errors';
import { analyticsTracker } from '../../src/shared/analytics/tracker';

describe('19.T5 — File test: ErrorReporter', () => {
  let reporter: ErrorReporter;

  beforeEach(() => {
    reporter = new ErrorReporter();
  });

  it('should capture error and forward to analytics tracker', () => {
    const trackSpy = vi.spyOn(analyticsTracker, 'track').mockResolvedValue(undefined);

    const testError = new Error('Test crash in renderer');
    reporter.captureError(testError, { contextTag: 'sidecar' });

    expect(trackSpy).toHaveBeenCalledWith('error_occurred', expect.objectContaining({
      message: 'Test crash in renderer',
      contextTag: 'sidecar',
    }));
  });

  it('should install global error handlers on window', () => {
    const addEventListenerSpy = vi.spyOn(window, 'addEventListener');

    reporter.install();

    expect(addEventListenerSpy).toHaveBeenCalledWith('error', expect.any(Function));
    expect(addEventListenerSpy).toHaveBeenCalledWith('unhandledrejection', expect.any(Function));
  });
});
