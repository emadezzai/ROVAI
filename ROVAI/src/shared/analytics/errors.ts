import { EVENTS } from './events';
import { analyticsTracker } from './tracker';
import { getSettings } from '../storage/settings';

export class ErrorReporter {
  private isInstalled: boolean = false;

  captureError(error: Error | unknown, context: Record<string, unknown> = {}): void {
    const err = error instanceof Error ? error : new Error(String(error));

    analyticsTracker.track(EVENTS.ERROR_OCCURRED, {
      message: err.message,
      stack: err.stack,
      name: err.name,
      ...context,
    }).catch(() => {});

    this.sendToSentry(err, context).catch(() => {});
  }

  private async sendToSentry(error: Error, context: Record<string, unknown>): Promise<void> {
    try {
      const settings = await getSettings();
      if (!settings.sentryDsn) return;

      await fetch(settings.sentryDsn, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exception: {
            values: [{ type: error.name, value: error.message, stacktrace: error.stack }],
          },
          extra: context,
          timestamp: Date.now(),
        }),
      });
    } catch {
      // Sentry send failure silently ignored
    }
  }

  install(): void {
    if (this.isInstalled) return;
    if (typeof window === 'undefined') return;

    this.isInstalled = true;

    window.addEventListener('error', (event) => {
      this.captureError(event.error || new Error(event.message), {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      });
    });

    window.addEventListener('unhandledrejection', (event) => {
      this.captureError(event.reason || new Error('Unhandled Promise Rejection'), {
        unhandled: true,
      });
    });
  }
}

export const errorReporter = new ErrorReporter();
