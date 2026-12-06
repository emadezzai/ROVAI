import { z } from 'zod';
import { SKILL_LIMITS } from './limits';
import { iconKey } from './icons';
import { OutputDefSchema } from './output';

/**
 * A ROVAI skill: runnable by the user via `/slug` and/or by the agent via `use_skill`.
 * Stored in IndexedDB; new fields remain optional or defaulted so v0 records parse cleanly.
 */
export const SkillArgSchema = z.object({
  name: z.string().min(1),
  label: z.string().default(''),
  required: z.boolean().default(false),
});

export const SkillInvocationSchema = z.enum(['both', 'user', 'agent']);
export type SkillInvocation = z.infer<typeof SkillInvocationSchema>;

export const SkillSurfaceContextSchema = z.enum(['selection', 'link', 'image', 'page']);
export type SkillSurfaceContext = z.infer<typeof SkillSurfaceContextSchema>;

export const SkillSurfacesSchema = z.object({
  contextMenu: z.array(SkillSurfaceContextSchema).default([]),
  inline: z.boolean().default(false),
  omnibox: z.boolean().default(true),
  ntp: z.boolean().default(false),
  slot: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
});
export type SkillSurfaces = z.infer<typeof SkillSurfacesSchema>;

export const SkillFileRefSchema = z.object({
  path: z.string().min(1).max(120),
  size: z.number().int().nonnegative(),
  mime: z.string().min(1).max(120),
});
export type SkillFileRef = z.infer<typeof SkillFileRefSchema>;

export const SkillMcpToolReqSchema = z.object({
  name: z.string().min(1),
  class: z.enum(['read', 'write']).optional(),
});
export type SkillMcpToolReq = z.infer<typeof SkillMcpToolReqSchema>;

export const SkillMcpReqSchema = z.object({
  serverId: z.string().min(1),
  catalogId: z.string().optional(),
  tools: z.array(SkillMcpToolReqSchema).max(30).default([]),
  optional: z.boolean().default(false),
});
export type SkillMcpReq = z.infer<typeof SkillMcpReqSchema>;

export const SkillStepTargetSchema = z.object({
  selector: z.string().optional(),
  label: z.string().optional(),
  url: z.string().optional(),
});
export type SkillStepTarget = z.infer<typeof SkillStepTargetSchema>;

export const SkillStepSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['open', 'act', 'extract', 'ask', 'approval', 'skill']),
  instruction: z.string().min(1),
  target: SkillStepTargetSchema.optional(),
  onFail: z.enum(['stop', 'agent', 'skip']).default('stop'),
  output: z
    .string()
    .regex(/^[a-z][a-z0-9_]{0,31}$/, 'lowercase identifier starting with a letter')
    .optional(),
  noApproval: z.boolean().optional(),
  skillId: z.string().optional(),
});
export type SkillStep = z.infer<typeof SkillStepSchema>;

export const SkillSourceSchema = z.object({
  kind: z.enum(['url', 'file', 'paste', 'sync']),
  url: z.string().optional(),
  commit: z.string().optional(),
  importedAt: z.number(),
  lastCheckedAt: z.number().optional(),
});
export type SkillSource = z.infer<typeof SkillSourceSchema>;

export const SkillSchema = z.object({
  id: z.string().min(1),
  slug: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[a-z0-9][a-z0-9-]*$/, 'lowercase letters, digits and dashes only'),
  name: z.string().min(1).max(60),
  description: z.string().max(SKILL_LIMITS.DESCRIPTION_MAX).default(''),
  icon: z
    .string()
    .max(24)
    .default('doc-text')
    .transform((v): string => iconKey(v)),
  invocation: SkillInvocationSchema.default('both'),
  kind: z.enum(['prompt', 'tools', 'workflow']).default('prompt'),
  /** Prepended to the system prompt when the skill is active. */
  instructions: z.string().default(''),
  /** Optional: rewrite the user's message. `{{input}}` is replaced with what they typed. */
  userTemplate: z.string().optional(),
  /** kind === 'tools': restrict the agent to this subset of tool names. */
  allowedTools: z.array(z.string()).optional(),
  /** kind === 'workflow': ordered steps executed sequentially by the workflow runner (015). */
  steps: z.array(SkillStepSchema).max(30).default([]),
  /** Optional model override for turns that use this skill. */
  model: z.string().optional(),
  /** Site-scoping match patterns (016). */
  matches: z.array(z.string()).max(20).default([]),
  excludeMatches: z.array(z.string()).max(20).default([]),
  siteOnly: z.boolean().default(false),
  suggest: z.boolean().default(true),
  /** Launch surface bindings (017). */
  surfaces: SkillSurfacesSchema.default({
    contextMenu: [],
    inline: false,
    omnibox: true,
    ntp: false,
  }),
  /** Bundle file index (019). */
  files: z.array(SkillFileRefSchema).max(SKILL_LIMITS.FILES_MAX).default([]),
  /** MCP server & tool dependencies (022). */
  requires: z
    .object({
      mcp: z.array(SkillMcpReqSchema).default([]),
    })
    .default({ mcp: [] }),
  /** Structured table/json output schema (020). */
  output: OutputDefSchema.default({ format: 'text', columns: [] }),
  /** Import provenance, reviewed capabilities, and first-run trust gate (021). */
  source: SkillSourceSchema.optional(),
  reviewedCapabilities: z.array(z.string()).default([]),
  declaredInvocation: SkillInvocationSchema.optional(),
  args: z.array(SkillArgSchema).default([]),
  builtin: z.boolean().default(false),
  enabled: z.boolean().default(true),
  scope: z.literal('user').default('user'),
  createdAt: z.number().default(() => Date.now()),
  updatedAt: z.number().default(() => Date.now()),
});

export type Skill = z.infer<typeof SkillSchema>;
export type SkillArg = z.infer<typeof SkillArgSchema>;
