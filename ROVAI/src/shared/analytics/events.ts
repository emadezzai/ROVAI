export const EVENTS = {
  // Lifecycle
  EXT_INSTALLED: 'ext_installed',
  EXT_UPDATED: 'ext_updated',
  EXT_UNINSTALLED: 'ext_uninstalled',
  SESSION_STARTED: 'session_started',
  SESSION_ENDED: 'session_ended',

  // Sidecar
  SIDECAR_OPENED: 'sidecar_opened',
  SIDECAR_CLOSED: 'sidecar_closed',
  SIDECAR_AUTO_OPENED: 'sidecar_auto_opened',

  // Messages
  MESSAGE_SENT: 'message_sent',
  MESSAGE_RECEIVED: 'message_received',
  MESSAGE_ERROR: 'message_error',

  // Tools
  TOOL_CALLED: 'tool_called',
  TOOL_COMPLETED: 'tool_completed',
  TOOL_FAILED: 'tool_failed',

  // Agent
  AGENT_TASK_STARTED: 'agent_task_started',
  AGENT_TASK_COMPLETED: 'agent_task_completed',
  AGENT_TASK_FAILED: 'agent_task_failed',
  AGENT_TASK_PAUSED: 'agent_task_paused',
  AGENT_TASK_RESUMED: 'agent_task_resumed',

  // Inline
  INLINE_OPENED: 'inline_opened',
  INLINE_ACTION_USED: 'inline_action_used',

  // Voice
  VOICE_STARTED: 'voice_started',
  VOICE_STOPPED: 'voice_stopped',

  // NTP
  NTP_OPENED: 'ntp_opened',
  NTP_SEARCH_SUBMITTED: 'ntp_search_submitted',

  // Settings
  SETTINGS_CHANGED: 'settings_changed',

  // Onboarding
  ONBOARDING_STARTED: 'onboarding_started',
  ONBOARDING_STEP_VIEWED: 'onboarding_step_viewed',
  ONBOARDING_COMPLETED: 'onboarding_completed',
  ONBOARDING_SKIPPED: 'onboarding_skipped',

  // Errors
  ERROR_OCCURRED: 'error_occurred',
  UNCAUGHT_EXCEPTION: 'uncaught_exception',
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

export interface AnalyticsEvent {
  event: string;
  properties: Record<string, unknown>;
  timestamp: number;
  sessionId?: string;
  userId?: string;
  extVersion?: string;
}
