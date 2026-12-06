import { z } from 'zod';

export const SettingsSchema = z.object({
  /** 'default' = the Chat slot's model; 'auto' = route per turn; `entryId:modelId` = pinned. */
  model: z.string().min(1).default('default'),
  theme: z.enum(['light', 'dark', 'system']).default('system'),
  sidecarPosition: z.enum(['left', 'right']).default('right'),
  autoOpenSidecar: z.boolean().default(true),
  autoOpenOnSelection: z.boolean().default(false),
  voiceEnabled: z.boolean().default(true),
  voiceBrowserControl: z.boolean().default(true),
  voice: z.string().default('alloy'),
  voiceId: z.string().default('male-en-1'),
  voiceSpeed: z.number().min(0.5).max(2.0).default(1.0),
  voicePitch: z.number().min(0.5).max(2.0).default(1.0),
  // Mic input
  micDeviceId: z.string().default(''),
  voiceMode: z.enum(['continuous', 'push-to-talk']).default('continuous'),
  voiceLanguage: z.string().default('ar-EG'),
  voiceInputVolume: z.number().min(0).max(1).default(1),
  voiceOutputVolume: z.number().min(0).max(1).default(1),
  voiceEchoCancellation: z.boolean().default(true),
  voiceNoiseSuppression: z.boolean().default(true),
  voiceAutoGainControl: z.boolean().default(true),
  telemetryEnabled: z.boolean().default(true),
  analyticsEndpoint: z.string().optional(),
  sentryDsn: z.string().optional(),
  shortcuts: z.record(z.string(), z.string()).default({}),
  blockedDomains: z.array(z.string()).default([]),
  language: z.string().default('en'),
  accentColor: z.string().default('#FF4F01'),
  temperature: z.number().min(0).max(2).default(0.7),
  maxTokens: z.number().min(1).max(32000).default(4096),
  // Agent behavior
  agentMaxSteps: z.number().min(5).max(200).default(30),
  agentTaskTimeoutSec: z.number().min(30).max(3600).default(600),
  agentConfirmDestructive: z.boolean().default(true),
  agentAutoPauseOnInput: z.boolean().default(true),
  agentLocalFileAccess: z.boolean().default(false),
  agentAllowDownloads: z.boolean().default(true),
  agentAllowTabCreation: z.boolean().default(true),
  agentAllowTabGrouping: z.boolean().default(true),
  agentProgressDescriptions: z.boolean().default(true),
  agentProgressScreenshots: z.boolean().default(true),
  // Folder-based cross-browser sync (File System Access API).
  syncEnabled: z.boolean().default(false),
  syncAuto: z.boolean().default(true),
  syncLastAt: z.number().optional(),
  settingsUpdatedAt: z.number().optional(),
});

export type Settings = z.infer<typeof SettingsSchema>;

export const MessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
  timestamp: z.number().optional().default(() => Date.now()),
  thought: z.string().optional(),
  hidden: z.boolean().optional(),
  skillOutput: z
    .object({
      format: z.enum(['table', 'json']),
      columns: z.array(z.record(z.string(), z.unknown())).default([]),
      rows: z.array(z.record(z.string(), z.unknown())).default([]),
      missing: z.array(z.object({ row: z.number(), col: z.string() })).optional(),
      missingCount: z.number().optional(),
      mismatch: z.boolean().optional(),
      errors: z.array(z.string()).optional(),
    })
    .optional(),
  ephemeral: z.boolean().optional(),
  courseSessionId: z.string().optional(),
  courseLessonIdx: z.number().int().nonnegative().optional(),
});

export type StoredMessage = z.infer<typeof MessageSchema>;

export const ConversationSchema = z.object({
  id: z.string().min(1),
  title: z.string().default('New Conversation'),
  // User-supplied rename; `title` stays the auto-derived headline.
  customTitle: z.string().optional(),
  createdAt: z.number().default(() => Date.now()),
  updatedAt: z.number().default(() => Date.now()),
  messages: z.array(MessageSchema).default([]),
  pinned: z.boolean().default(false),
});

export type Conversation = z.infer<typeof ConversationSchema>;

export const MemorySchema = z.object({
  id: z.string().min(1),
  content: z.string().min(1),
  tags: z.array(z.string()).default([]),
  source: z.enum(['user', 'auto', 'inference']).default('user'),
  createdAt: z.number().default(() => Date.now()),
  lastAccessed: z.number().optional(),
});

export type Memory = z.infer<typeof MemorySchema>;

export const TraceSchema = z.object({
  id: z.string(),
  taskId: z.string(),
  action: z.string(),
  timestamp: z.number().default(() => Date.now()),
  data: z.record(z.string(), z.unknown()).optional(),
  error: z.string().optional(),
});

export type Trace = z.infer<typeof TraceSchema>;
