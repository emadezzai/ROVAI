// State types for the ROVAI Sidecar UI

export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result?: unknown;
  status: 'pending' | 'running' | 'complete' | 'error';
  startTime?: number;
  endTime?: number;
  error?: string;
}

export interface Citation {
  url: string;
  title: string;
  snippet?: string;
}

export interface Attachment {
  type: 'image' | 'file';
  url?: string;
  data?: string;
  mimeType: string;
  name?: string;
}

export interface Message {
  id: string;
  role: MessageRole;
  content: string; // markdown string
  html?: string;   // pre-rendered or cached sanitized HTML
  status: 'pending' | 'streaming' | 'complete' | 'error';
  toolCalls?: ToolCall[];
  citations?: Citation[];
  attachments?: Attachment[];
  // Screenshots / page images captured during this turn, keyed by the number the
  // model uses in a [[img:N]] / [[shot:N]] token to embed them inline.
  screenshots?: Record<string, string>;
  // Playable page videos / embeds, keyed by the [[video:N]] number.
  media?: Record<string, MediaItem>;
  // Slash-command skill this message was sent with (shown as a chip on the turn).
  skill?: { slug: string; name: string; icon: string };
  // Agent-chosen skill attribution on an assistant turn (feature 014).
  skillAttribution?: TurnSkillAttribution;
  // Structured table/json result attached to an assistant turn (feature 020).
  skillOutput?: SkillOutputPart;
  // Previous assistant answer collapsed after "Change" rerun (feature 014).
  collapsed?: boolean;
  timestamp: number;
  error?: string;
  /** When true, message is retained for LLM context/history but omitted from the visual chat feed. */
  hidden?: boolean;
  /** Ephemeral turn (e.g. a per-lesson course prompt carrying a huge transcript): never re-shipped in history. */
  ephemeral?: boolean;
  /** Assistant lesson answer belonging to a course-study document (feature 005). */
  courseSessionId?: string;
  /** 0-based lesson index inside that course session — lets the doc dedupe retries per lesson. */
  courseLessonIdx?: number;
  /** Custom label when the user prompt is rendered in a folded accordion. */
  promptTitle?: string;
  /** Explicitly marks the message as a prompt to fold in the UI. */
  isPrompt?: boolean;
}

export interface MediaItem {
  kind: 'video' | 'youtube' | 'vimeo';
  src: string;
  poster?: string;
  title?: string;
}

export interface SelectionContext {
  text: string;
  url?: string;
  title?: string;
}

/**
 * A comment the user attached to a piece of the conversation: the quoted text
 * plus what they wrote about it. They queue up in the composer and are sent
 * together with the next message.
 */
export interface QuoteComment {
  id: string;
  quote: string;
  comment: string;
  messageId?: string;
  role?: MessageRole;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ApprovalCardState {
  approvalId: string;
  conversationId?: string;
  runId?: string;
  skillId?: string;
  toolName?: string;
  title: string;
  fields: Array<{ label: string; value: string; editable?: boolean }>;
  rows?: string[][];
  allowRemember?: boolean;
}

export interface SkillLockState {
  skillId: string;
  slug: string;
  name: string;
  missing: Array<{ serverId: string; catalogId?: string; optional: boolean }>;
  signIn: string[];
  drift: Array<{ serverId: string; serverName: string; tool: string }>;
}

export interface WorkflowStepView {
  id: string;
  type: 'open' | 'act' | 'extract' | 'ask' | 'approval' | 'skill';
  instruction: string;
  status: 'pending' | 'running' | 'done' | 'failed' | 'skipped' | 'paused' | 'stopped';
  ms?: number;
  note?: string;
}

export interface WorkflowRunState {
  runId: string;
  conversationId: string;
  skillId: string;
  slug: string;
  name: string;
  status: 'running' | 'paused' | 'done' | 'failed' | 'stopped' | 'interrupted';
  steps: WorkflowStepView[];
  failedStep?: { id: string; index: number; error: string; instruction: string };
  interruptedStepIndex?: number;
}

export interface RecorderState {
  tabId?: number;
  active: boolean;
  steps: import('../../shared/skills/schema').SkillStep[];
}

export interface SkillOutputPart {
  conversationId?: string;
  messageId?: string;
  format: 'table' | 'json';
  columns: Array<{ name: string; type: string; required?: boolean; description?: string; options?: string[] }>;
  rows: Array<Record<string, unknown>>;
  missing?: Array<{ row: number; col: string }>;
  missingCount?: number;
  mismatch?: boolean;
  errors?: string[];
}

export interface TurnSkillAttribution {
  slug: string;
  name: string;
  reason?: string;
  by: 'agent' | 'user';
  status: 'active' | 'unavailable';
}

export interface ConversationState {
  conversationId: string | null;
  messages: Message[];
  isStreaming: boolean;
  error: string | null;
  currentTaskId: string | null;
  selection: SelectionContext | null;
  theme: ThemeMode;
  locale: 'en' | 'ar';
  // The tab the panel is currently showing a conversation for, plus a cache of
  // every other tab's conversation so switching tabs swaps threads instantly.
  activeTabId: number | null;
  conversationsByTab: Record<number, Message[]>;
  // Which saved conversation each tab is currently on (persisted to IndexedDB).
  conversationIdByTab: Record<number, string>;
  // Slash-command skill bound to the current conversation.
  activeSkillId: string | null;
  // Agent-selected skill attribution keyed by assistant message id (feature 014).
  skillByTurn: Record<string, TurnSkillAttribution>;
  // Comments queued on quoted parts of the thread, sent with the next message.
  comments: QuoteComment[];
  // A clarifying question the agent is waiting on (ask_user tool).
  pendingPrompt: { promptId: string; taskId?: string; question: string } | null;
  // A write/approval confirmation card waiting on user decision (feature 022 / 015 / 020).
  pendingApproval: ApprovalCardState | null;
  // Pre-run MCP requirement lock card shown inline when required connection is missing.
  skillLock: SkillLockState | null;
  // Live workflow run progress & failure/resume view (feature 015).
  workflowRun: WorkflowRunState | null;
  // Active step recorder draft list (feature 015).
  recorder: RecorderState | null;
}

export type Action =
  | { type: 'ADD_MESSAGE'; payload: Message }
  | { type: 'APPEND_TO_MESSAGE'; payload: { id: string; chunk: string } }
  | { type: 'COMPLETE_MESSAGE'; payload: { id: string; content?: string; citations?: Citation[] } }
  | { type: 'SET_TURN_SKILL'; payload: { messageId?: string; skill: TurnSkillAttribution } }
  | { type: 'COLLAPSE_MESSAGE'; payload: { id: string } }
  | { type: 'ADD_TOOL_CALL'; payload: { messageId?: string; toolCall: ToolCall } }
  | { type: 'UPDATE_TOOL_CALL'; payload: { id: string; result?: unknown; status: ToolCall['status']; error?: string } }
  | { type: 'ADD_SCREENSHOT'; payload: { messageId?: string; id: string; dataUrl: string } }
  | { type: 'ADD_MEDIA'; payload: { messageId?: string; id: string; item: MediaItem } }
  | { type: 'SET_STREAMING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_SELECTION'; payload: SelectionContext | null }
  | { type: 'SET_THEME'; payload: ThemeMode }
  | { type: 'SET_LOCALE'; payload: 'en' | 'ar' }
  | { type: 'CLEAR_MESSAGES' }
  | { type: 'SWITCH_TAB'; payload: { tabId: number } }
  | { type: 'SET_ACTIVE_SKILL'; payload: { id: string | null } }
  | { type: 'ADD_COMMENT'; payload: QuoteComment }
  | { type: 'REMOVE_COMMENT'; payload: { id: string } }
  | { type: 'CLEAR_COMMENTS' }
  | { type: 'LOAD_CONVERSATION'; payload: { id: string; messages: Message[] } }
  | { type: 'NEW_CONVERSATION'; payload: { id: string } }
  | { type: 'INIT_CONVERSATION'; payload: { conversationId: string } }
  | { type: 'SET_CONVERSATION_ID'; payload: { conversationId: string } }
  | { type: 'SET_PENDING_PROMPT'; payload: ConversationState['pendingPrompt'] }
  | { type: 'SET_SKILL_APPROVAL'; payload: ApprovalCardState | null }
  | { type: 'SET_SKILL_LOCK'; payload: SkillLockState | null }
  | { type: 'SET_WORKFLOW_RUN'; payload: WorkflowRunState | null }
  | { type: 'SET_RECORDER_STATE'; payload: RecorderState | null }
  | { type: 'SET_MESSAGE_SKILL_OUTPUT'; payload: SkillOutputPart };

