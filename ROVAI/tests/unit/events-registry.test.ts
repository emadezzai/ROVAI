import { describe, it, expect } from 'vitest';
import { EVENTS } from '../../src/shared/analytics/events';

describe('19.T1 — File test: events registry', () => {
  it('should export EVENTS with at least 20 standard event types', () => {
    expect(EVENTS).toBeDefined();
    const eventKeys = Object.keys(EVENTS);
    expect(eventKeys.length).toBeGreaterThanOrEqual(20);

    // Verify key categories exist
    expect(EVENTS.EXT_INSTALLED).toBe('ext_installed');
    expect(EVENTS.SIDECAR_OPENED).toBe('sidecar_opened');
    expect(EVENTS.MESSAGE_SENT).toBe('message_sent');
    expect(EVENTS.MESSAGE_RECEIVED).toBe('message_received');
    expect(EVENTS.TOOL_CALLED).toBe('tool_called');
    expect(EVENTS.AGENT_TASK_STARTED).toBe('agent_task_started');
    expect(EVENTS.VOICE_STARTED).toBe('voice_started');
    expect(EVENTS.NTP_OPENED).toBe('ntp_opened');
    expect(EVENTS.SETTINGS_CHANGED).toBe('settings_changed');
    expect(EVENTS.ERROR_OCCURRED).toBe('error_occurred');
  });
});
