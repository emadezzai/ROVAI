import { AnalyticsEvent } from './events';
import { sanitizeProperties } from './privacy';
import { getSettings } from '../storage/settings';
import { hasConsent } from './consent';

const BUFFER_KEY_PREFIX = 'analytics:buffer:';

export class AnalyticsTracker {
  private buffer: AnalyticsEvent[] = [];
  private flushInterval: ReturnType<typeof setInterval> | null = null;
  private sessionId: string = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  private userId: string = 'anonymous';

  constructor() {
    this.initSession();
  }

  private async initSession() {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const res = await chrome.storage.local.get('session');
        const sessionObj = res && typeof res['session'] === 'object' ? (res['session'] as { user?: { id?: string } }) : undefined;
        if (sessionObj?.user?.id) {
          this.userId = sessionObj.user.id;
        }
      } catch {
        // ignore
      }
    }
  }

  setUserId(id: string): void {
    this.userId = id;
  }

  async track(
    event: string,
    properties: Record<string, unknown> = {},
  ): Promise<void> {
    try {
      const consent = await hasConsent();
      if (!consent) return;

      const settings = await getSettings();
      if (!settings.telemetryEnabled) return;

      const sanitizedProps = sanitizeProperties(properties);
      const extVersion =
        typeof chrome !== 'undefined' && chrome.runtime?.getManifest
          ? chrome.runtime.getManifest()?.version || '0.0.1'
          : '0.0.1';

      const eventObj: AnalyticsEvent = {
        event,
        properties: sanitizedProps,
        timestamp: Date.now(),
        sessionId: this.sessionId,
        userId: this.userId,
        extVersion,
      };

      this.buffer.push(eventObj);

      if (this.buffer.length >= 20) {
        await this.flush();
      }
    } catch {
      // Telemetry must never crash application code
    }
  }

  async flush(): Promise<void> {
    if (this.buffer.length === 0) return;

    const events = [...this.buffer];
    this.buffer = [];

    // Persist locally in chrome.storage.local
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const key = `${BUFFER_KEY_PREFIX}${Date.now()}`;
        await chrome.storage.local.set({ [key]: events });
      } catch {
        // storage quota or error
      }
    }

    // Optionally forward to remote telemetry endpoint if configured
    try {
      const settings = await getSettings();
      if (settings.analyticsEndpoint) {
        const res = await fetch(settings.analyticsEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ events }),
        });
        if (!res.ok) {
          // Re-buffer on HTTP error
          this.buffer.unshift(...events);
        }
      }
    } catch {
      // Network failure: re-buffer to retry later
      this.buffer.unshift(...events);
    }
  }

  startAutoFlush(intervalMs: number = 30000): void {
    if (this.flushInterval) clearInterval(this.flushInterval);
    this.flushInterval = setInterval(() => {
      this.flush().catch(() => {});
    }, intervalMs);
  }

  stopAutoFlush(): void {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
  }

  async exportData(): Promise<AnalyticsEvent[]> {
    const allEvents: AnalyticsEvent[] = [...this.buffer];
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const data = await chrome.storage.local.get(null);
      for (const [k, val] of Object.entries(data || {})) {
        if (k.startsWith(BUFFER_KEY_PREFIX) && Array.isArray(val)) {
          allEvents.push(...(val as AnalyticsEvent[]));
        }
      }
    }
    return allEvents;
  }

  async clearData(): Promise<void> {
    this.buffer = [];
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const data = await chrome.storage.local.get(null);
      const toRemove: string[] = [];
      for (const k of Object.keys(data || {})) {
        if (k.startsWith(BUFFER_KEY_PREFIX)) {
          toRemove.push(k);
        }
      }
      if (toRemove.length > 0) {
        await chrome.storage.local.remove(toRemove);
      }
    }
  }
}

export const analyticsTracker = new AnalyticsTracker();
