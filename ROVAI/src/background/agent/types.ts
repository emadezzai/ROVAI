import type Anthropic from '@anthropic-ai/sdk';
import type { SkillActivatedEvent, SkillRuntime } from '../skills/runtime';

export type AgentTaskStatus = 'idle' | 'running' | 'paused' | 'done' | 'error' | 'stopped';

export type AgentEvent =
  | { type: 'token'; text: string; taskId: string }
  | { type: 'thinking'; text: string; taskId: string }
  | { type: 'tool_call_start'; id: string; name: string; input: unknown; taskId: string }
  | { type: 'tool_call'; id: string; name: string; args: Record<string, unknown>; taskId: string }
  | { type: 'tool_result'; id: string; name?: string; result: unknown; isError?: boolean; taskId: string }
  | { type: 'skill_activated'; event: SkillActivatedEvent; taskId: string }
  | { type: 'screenshot'; dataUrl: string; step: number; taskId: string }
  | { type: 'reflection_required'; reason: string; taskId: string }
  | { type: 'pause'; is_paused: boolean; reason?: string; taskId: string }
  | { type: 'resume'; taskId: string }
  | { type: 'done'; status: AgentTaskStatus; text: string; taskId: string }
  | { type: 'error'; error: string; taskId: string };

export interface AgentTaskOptions {
  taskId: string;
  conversationId?: string;
  initialPrompt: string;
  sidecarTabId?: number | null;
  activeTabId?: number | null;
  abortSignal?: AbortSignal;
  maxSteps?: number;
  /** `entryId:modelId` pin; omitted = the slot's model. */
  model?: string;
  /** Slot the task runs on (default 'agent'). */
  slot?: 'chat' | 'agent' | 'fast' | 'vision';
  /** Explicit Anthropic-wire credentials: test seam only. Production code leaves these unset. */
  apiKey?: string;
  baseURL?: string;
  selectedText?: string;
  activeTabUrl?: string;
  systemPrompt?: string;
  seedMessages?: Array<{ role: 'user' | 'assistant'; content: string | Anthropic.ContentBlockParam[] }>;
  tools?: Anthropic.Tool[];
  skillRuntime?: SkillRuntime;
  skillCatalogBlock?: string;
  skillTools?: Anthropic.Tool[];
  reflection?: boolean | 'on-mutation';
  overlay?: 'at-start' | 'on-first-mutation' | 'never';
  executorContext?: { backgroundFromNtp?: boolean; protectedTabId?: number };
  sink?: (event: AgentEvent) => void;
  checkpoint?: boolean;
  skipInitialObservation?: boolean;
  onTabControlled?: (tabId: number) => boolean | Promise<boolean>;
}

export interface ToolCallPayload {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolResultPayload {
  id: string;
  name?: string;
  result: unknown;
  isError?: boolean;
}

export interface AgentStepTrace {
  stepNumber: number;
  timestamp: number;
  assistantText?: string;
  thinking?: string;
  toolCalls?: ToolCallPayload[];
  toolResults?: ToolResultPayload[];
  tokensEstimated?: number;
}

export interface CheckpointData {
  taskId: string;
  status: AgentTaskStatus;
  currentStep: number;
  maxSteps: number;
  initialPrompt: string;
  messages: Anthropic.MessageParam[];
  traces: AgentStepTrace[];
  savedAt: number;
  sidecarTabId?: number | null;
  activeTabId?: number | null;
  activeTabUrl?: string;
  selectedText?: string;
}

export const ACTION_STATUS_MAP: Record<string, string> = {
  click: 'Clicking',
  type: 'Typing',
  fill: 'Filling form',
  scroll: 'Scrolling',
  scroll_to: 'Scrolling to an element',
  drag: 'Dragging',
  hover: 'Hovering',
  press: 'Pressing key',
  wait: 'Waiting',
  screenshot: 'Taking screenshot',
  read: 'Reading page',
  open_page: 'Creating tab',
  close_tabs: 'Closing tabs',
  close_browser_tabs: 'Closing tabs',
  group_tabs: 'Grouping tabs',
  group_open_browser_tabs: 'Grouping tabs',
  search_history: 'Searching history',
  search_bookmarks: 'Searching bookmarks',
  search_tabs: 'Searching tabs',
  take_screenshot: 'Taking screenshot',
  get_url_content: 'Reading page',
  browser_get_url_content: 'Reading page',
  browser_act: 'Working',
  browser_read: 'Reading page',
  download: 'Downloading',
  manage_cookies: 'Managing cookies',
  search_browser: 'Searching',
  search_web: 'Searching the web',
  manage_tab: 'Managing tabs',
  ungroup_tabs: 'Ungrouping tabs',
  ungroup_open_browser_tabs: 'Ungrouping tabs',
  list_tab_groups: 'Listing tab groups',
  list_bookmarks: 'Listing bookmarks',
  get_page_html: 'Reading page',
  get_selection: 'Reading selection',
  find_elements: 'Finding elements',
  find_by_text: 'Finding elements',
  find_by_role: 'Finding elements',
  clear_browsing_data: 'Clearing browsing data',
  manage_permissions: 'Checking permissions',
  voice_browser_control: 'Working',
  generate_image: 'Generating image',
};

export function actionToStatus(actionOrTool: string, input?: Record<string, unknown> | null): string {
  const normalized = (actionOrTool || '').toLowerCase().trim();

  // If tool is browser_act and has a specific sub-action
  if (normalized === 'browser_act' && input && typeof input.action === 'string') {
    const subAction = input.action.toLowerCase().trim();
    if (ACTION_STATUS_MAP[subAction]) {
      return ACTION_STATUS_MAP[subAction];
    }
  }

  if (ACTION_STATUS_MAP[normalized]) {
    return ACTION_STATUS_MAP[normalized];
  }

  // Handle common aliases or underscored variations
  const mappedKey = Object.keys(ACTION_STATUS_MAP).find(
    (k) => k.replace(/_/g, '') === normalized.replace(/_/g, ''),
  );
  if (mappedKey) {
    return ACTION_STATUS_MAP[mappedKey];
  }

  return 'Working';
}
