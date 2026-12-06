import { z } from 'zod';

export type SenderClass = 'extension' | 'content';

export function classifySender(
  sender: chrome.runtime.MessageSender | undefined,
  extId: string,
): SenderClass {
  if (
    sender &&
    sender.id === extId &&
    typeof sender.url === 'string' &&
    sender.url.startsWith(`chrome-extension://${extId}/`)
  ) {
    return 'extension';
  }
  return 'content';
}

const EmptyOrUndefinedSchema = z.union([z.undefined(), z.object({}).strict()]);

export const CONTENT_ALLOWLIST: Record<string, z.ZodTypeAny> = {
  USER_SELECTION_CAPTURED: z
    .object({
      selection: z
        .object({
          text: z.string().max(20000),
          url: z.string().max(2000).optional(),
          title: z.string().max(500).optional(),
          rect: z.record(z.string(), z.unknown()).optional(),
        })
        .passthrough()
        .optional(),
      text: z.string().max(20000).optional(),
      url: z.string().max(2000).optional(),
      title: z.string().max(500).optional(),
      rect: z.record(z.string(), z.unknown()).optional(),
    })
    .refine((d) => d.selection !== undefined || d.text !== undefined),

  SCREENSHOT_REGION: z.object({
    rect: z.object({
      x: z.number().min(0),
      y: z.number().min(0),
      width: z.number().min(0),
      height: z.number().min(0),
    }),
    frameIndex: z.number().int().min(0).optional(),
    dpr: z.number().positive().optional(),
  }),

  CONTEXT_ASK: z.object({
    prompt: z.string().min(1).max(8000),
    selection: z.unknown().optional(),
    ts: z.number().optional(),
    promptLabel: z.string().max(500).optional(),
    images: z.array(z.string()).max(10).optional(),
  }),

  SKILL_LAUNCH: z.object({
    skillId: z.string().min(1).max(80),
    tabId: z.number().int().positive().optional(),
    prompt: z.string().max(8000).optional(),
    ctx: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('selection'), text: z.string().max(20000) }),
      z.object({ kind: z.literal('link'), url: z.string().max(2000) }),
      z.object({ kind: z.literal('image'), url: z.string().max(2000) }),
      z.object({ kind: z.literal('page') }),
    ]),
  }),

  // Inline popover runs in the page (content script context).
  INLINE_ASK: z
    .object({
      prompt: z.string().min(1).max(100000),
      selection: z.object({ text: z.string().max(20000) }).passthrough(),
      action: z.string().max(50).optional(),
    })
    .passthrough(),
  INLINE_QUICK_REPLY: z
    .object({
      prompt: z.string().min(1).max(100000),
      selection: z.object({ text: z.string().max(20000) }).passthrough().optional(),
      action: z.string().max(50).optional(),
    })
    .passthrough(),
  INLINE_REMEMBER: z.object({ text: z.string().max(1000), url: z.string().max(2000).optional() }).passthrough(),
  INLINE_REPLACE: z.object({ text: z.string().max(20000) }).passthrough(),
  ROVAI_OPEN_SIDECAR: EmptyOrUndefinedSchema,

  STUDY_VIDEO: z.object({
    videoTitle: z.string().max(500).optional(),
    videoUrl: z.string().max(2000).optional(),
    chapters: z.array(z.unknown()).max(500),
    ts: z.number().optional(),
  }),

  VIDEO_TRANSCRIPT_RES: z
    .object({
      segments: z.array(z.unknown()).max(5000).optional(),
    })
    .passthrough(),

  GET_OVERLAY_STATE: EmptyOrUndefinedSchema,

  BROWSER_TASK_PAUSE_RESUME: z
    .object({
      isPaused: z.boolean().optional(),
      paused: z.boolean().optional(),
    })
    .refine((d) => typeof d.isPaused === 'boolean' || typeof d.paused === 'boolean'),

  RECORDER_EVENT: z.object({
    type: z.enum(['click', 'change', 'submit', 'nav']),
    selector: z.string().max(500).optional(),
    label: z.string().max(200).optional(),
    value: z.string().max(2000).optional(),
    url: z.string().max(2000).optional(),
  }),
};

export type GateResult =
  | { ok: true; senderClass: SenderClass; msg: { type: string; payload?: unknown } }
  | { ok: false; code: 'forbidden' | 'invalid-payload'; message: string };

export function gateMessage(
  msg: unknown,
  sender: chrome.runtime.MessageSender | undefined,
  extId: string = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : '',
): GateResult {
  if (!msg || typeof msg !== 'object' || typeof (msg as { type?: unknown }).type !== 'string') {
    return { ok: false, code: 'invalid-payload', message: 'invalid payload' };
  }

  const typedMsg = msg as { type: string; payload?: unknown };
  const senderClass = classifySender(sender, extId);

  if (senderClass === 'extension') {
    return { ok: true, senderClass, msg: typedMsg };
  }

  const schema = CONTENT_ALLOWLIST[typedMsg.type];
  if (!schema) {
    return { ok: false, code: 'forbidden', message: 'forbidden' };
  }

  const parsed = schema.safeParse(typedMsg.payload);
  if (!parsed.success) {
    return { ok: false, code: 'invalid-payload', message: 'invalid payload' };
  }

  // Validate only: the schema guards the fields it names, but the handler still
  // receives the original payload so fields outside the schema are not dropped.
  return {
    ok: true,
    senderClass,
    msg: { type: typedMsg.type, payload: typedMsg.payload },
  };
}
