import type Anthropic from '@anthropic-ai/sdk';
import { MSG } from '../../shared/ipc/types';
import { SKILL_LIMITS } from '../../shared/skills/limits';
import { getSkill } from '../../shared/skills/registry';
import {
  getSkillFile,
  listSkillFiles,
  normalizeSkillFilePath,
  READ_SKILL_FILE_MAX_BYTES,
} from '../../shared/skills/files';
import type { Skill, SkillFileRef } from '../../shared/skills/schema';
import { toJsonSchema, validateOutput } from '../../shared/skills/output';
import { checkRequirements } from './mcp-requirements';
import { recordRun } from './runs';
import { mcpRegistry } from '../mcp/registry';
import { broadcast } from '../state';
import {
  buildSkillCatalog,
  readRecentSkills,
  recordSkillRecent,
  toolsAvailableForSkill,
  type CatalogSelectionContext,
} from '../../shared/skills/catalog';

export { readRecentSkills, recordSkillRecent };
export const USE_SKILL = 'use_skill';
export const READ_SKILL_FILE = 'read_skill_file';
export const SKILL_OUTPUT = 'skill_output';

export interface SkillActivatedEvent {
  type: typeof MSG.SKILL_ACTIVATED;
  conversationId?: string;
  taskId?: string;
  turnId?: string;
  slug: string;
  name: string;
  reason?: string;
  by: 'agent' | 'user';
  status: 'active' | 'unavailable';
}

export interface SkillRuntimeIO {
  conversationId?: string;
  taskId?: string;
  emit(event: SkillActivatedEvent): void;
}

export interface SkillRuntime {
  active: Skill | null;
  activeRunId?: string;
  use(args: { slug: string; reason?: string }, io: SkillRuntimeIO): Promise<string>;
  readFile(args: { path: string }): Promise<unknown>;
  submitOutput?(args: unknown, io?: { conversationId?: string }): Promise<string>;
}

export interface CatalogContext extends CatalogSelectionContext {
  loadSkill?: (slug: string) => Promise<Skill | null>;
}

export interface CatalogBuildResult {
  block: string;
  tools: Anthropic.Tool[];
  runtime: SkillRuntime;
  overflow: number;
}

const USE_SKILL_TOOL_DEF: Anthropic.Tool = {
  name: USE_SKILL,
  description:
    'Load the full instructions for a skill from the <skills> catalog when it matches the user request.',
  input_schema: {
    type: 'object',
    properties: {
      slug: {
        type: 'string',
        description: 'Exact skill slug from the <skills> catalog.',
      },
      reason: {
        type: 'string',
        description: 'Short reason why this skill fits (under 60 characters).',
      },
    },
    required: ['slug'],
  },
};

export const READ_SKILL_FILE_TOOL_DEF: Anthropic.Tool = {
  name: READ_SKILL_FILE,
  description:
    'Read a bundled reference file or image from the currently active skill (by relative path from the skill\'s Files index).',
  input_schema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Relative file path listed under the active skill\'s Files index.',
      },
    },
    required: ['path'],
  },
};

export function outputToolDef(skill?: Skill | null): Anthropic.Tool {
  const schema =
    skill?.output && skill.output.format !== 'text'
      ? toJsonSchema(skill.output)
      : { type: 'object', properties: { rows: { type: 'array' } } };
  return {
    name: SKILL_OUTPUT,
    description:
      'Submit the structured result matching the active skill output columns/schema.',
    input_schema: schema as Anthropic.Tool.InputSchema,
  };
}

export function createStaticSkillRuntime(activeSkill: Skill | null = null): SkillRuntime {
  let outputTries = 0;
  return {
    active: activeSkill,
    async use(args) {
      return `Skill "${args.slug}" is not available; continue without it.`;
    },
    async readFile(args) {
      return readActiveSkillFile(this.active, args?.path);
    },
    async submitOutput(args, io) {
      return submitSkillOutput(this.active, args, ++outputTries, io?.conversationId);
    },
  };
}

export function submitSkillOutput(
  active: Skill | null,
  args: unknown,
  tries: number,
  conversationId?: string,
): string {
  if (!active || active.output?.format === 'text') {
    throw new Error('Active skill does not define a structured output.');
  }
  const checked = validateOutput(active.output, args);
  if (!checked.ok) {
    if (tries < 2) {
      throw new Error(`Invalid skill_output (${checked.errors.join('; ')}). Fix and retry.`);
    }
    broadcast('sidecar', {
      type: MSG.SKILL_OUTPUT,
      payload: {
        conversationId,
        format: active.output.format,
        columns: active.output.columns,
        rows: [],
        mismatch: true,
        errors: checked.errors,
      },
    });
    return `Validation failed twice (${checked.errors.join('; ')}); falling back to plain answer.`;
  }
  broadcast('sidecar', {
    type: MSG.SKILL_OUTPUT,
    payload: {
      conversationId,
      format: active.output.format,
      columns: active.output.columns,
      rows: checked.rows,
      missing: checked.missing,
      missingCount: checked.missingCount,
    },
  });
  return 'ok';
}

export async function readActiveSkillFile(active: Skill | null, rawPath: string): Promise<unknown> {
  if (!active) {
    return 'No active skill; read_skill_file is only available after activating a skill.';
  }
  let cleanPath: string;
  try {
    cleanPath = normalizeSkillFilePath(rawPath);
  } catch (err) {
    return err instanceof Error ? err.message : 'Invalid file path.';
  }
  const rec = await getSkillFile(active.id, cleanPath).catch(() => null);
  if (!rec) {
    return `File not found: ${cleanPath}`;
  }
  if (rec.isImage) {
    const base64 = rec.content.includes(',') ? rec.content.split(',')[1] ?? '' : rec.content;
    return {
      path: rec.path,
      mime: rec.mime,
      size: rec.size,
      image: {
        type: 'base64',
        media_type: rec.mime,
        data: base64,
      },
    };
  }
  const encoder = new TextEncoder();
  const bytes = encoder.encode(rec.content);
  if (bytes.byteLength > READ_SKILL_FILE_MAX_BYTES) {
    const truncated = new TextDecoder().decode(bytes.slice(0, READ_SKILL_FILE_MAX_BYTES));
    return `${truncated}\n\n[Truncated to 200 KB of ${rec.size} bytes for ${rec.path}]`;
  }
  return rec.content;
}

const NOOP_RUNTIME: SkillRuntime = createStaticSkillRuntime(null);

function fillSkillInstructions(skill: Skill, args?: Record<string, string>): string {
  let filled = skill.instructions || '';
  for (const a of skill.args || []) {
    filled = filled.replace(new RegExp(`\\{\\{\\s*${a.name}\\s*\\}\\}`, 'g'), args?.[a.name] ?? '');
  }
  return filled;
}

export function buildCatalog(skills: Skill[], ctx: CatalogContext = {}): CatalogBuildResult {
  const selection = buildSkillCatalog(skills, ctx);
  if (selection.included.length === 0) {
    return { block: '', tools: [], runtime: NOOP_RUNTIME, overflow: 0 };
  }

  const offeredBySlug = new Map(selection.included.map((s) => [s.slug, s]));
  const loadSkill = ctx.loadSkill ?? getSkill;

  const runtime: SkillRuntime = {
    active: null,
    async use(args, io) {
      const slug = typeof args?.slug === 'string' ? args.slug.trim() : '';
      const offered = offeredBySlug.get(slug);
      const fresh = slug ? await loadSkill(slug).catch(() => null) : null;

      if (
        !fresh ||
        !fresh.enabled ||
        fresh.invocation === 'user' ||
        !toolsAvailableForSkill(fresh, ctx.availableToolNames)
      ) {
        this.active = null;
        if (offered) {
          io.emit({
            type: MSG.SKILL_ACTIVATED,
            conversationId: io.conversationId,
            taskId: io.taskId,
            slug: offered.slug,
            name: offered.name,
            by: 'agent',
            status: 'unavailable',
          });
        }
        return `Skill "${slug}" is not available; continue without it.`;
      }

      if (!offered) {
        this.active = null;
        return `Skill "${slug}" is not available; continue without it.`;
      }

      if ((fresh.requires?.mcp?.length ?? 0) > 0) {
        await mcpRegistry.loadPersisted().catch(() => {});
      }
      const reqCheck = checkRequirements(fresh);
      if (!reqCheck.ok) {
        this.active = null;
        broadcast('sidecar', {
          type: MSG.SKILL_RUN_STATE,
          payload: {
            state: 'locked',
            conversationId: io.conversationId,
            skillId: fresh.id,
            slug: fresh.slug,
            name: fresh.name,
            missing: reqCheck.missing,
            signIn: reqCheck.signIn,
            drift: reqCheck.drift,
          },
        });
        return `Skill "${fresh.name}" requires MCP connection (${reqCheck.missing.map((m) => m.serverId).concat(reqCheck.signIn).join(', ')}). Paused for user.`;
      }

      if (fresh.kind === 'workflow' && (fresh.steps?.length ?? 0) > 0) {
        const { runWorkflow } = await import('./workflow');
        void recordSkillRecent(fresh.slug);
        io.emit({
          type: MSG.SKILL_ACTIVATED,
          conversationId: io.conversationId,
          taskId: io.taskId,
          slug: fresh.slug,
          name: fresh.name,
          reason: typeof args?.reason === 'string' ? args.reason.trim().slice(0, SKILL_LIMITS.REASON_MAX) : undefined,
          by: 'agent',
          status: 'active',
        });
        const handle = runWorkflow(fresh, {
          tabId: null,
          inputs: { input: typeof args?.reason === 'string' ? args.reason : '' },
          conversationId: io.conversationId || `conv-${Date.now()}`,
          trigger: 'agent',
        });
        const wfRes = await handle.done;
        return JSON.stringify(wfRes);
      }

      const liveRecords = await listSkillFiles(fresh.id).catch(() => []);
      const fileIndex: SkillFileRef[] =
        liveRecords.length > 0
          ? liveRecords.map((r) => ({ path: r.path, size: r.size, mime: r.mime }))
          : fresh.files ?? [];
      this.active = { ...fresh, files: fileIndex };
      const reason =
        typeof args?.reason === 'string' && args.reason.trim()
          ? args.reason.trim().slice(0, SKILL_LIMITS.REASON_MAX)
          : undefined;

      void recordSkillRecent(fresh.slug);
      const startedRun = await recordRun({
        skillId: fresh.id,
        skillSlug: fresh.slug,
        skillName: fresh.name,
        conversationId: io.conversationId,
        taskIds: io.taskId ? [io.taskId] : undefined,
        trigger: 'agent',
        status: 'running',
      }).catch(() => null);
      this.activeRunId = startedRun?.id;
      io.emit({
        type: MSG.SKILL_ACTIVATED,
        conversationId: io.conversationId,
        taskId: io.taskId,
        slug: fresh.slug,
        name: fresh.name,
        reason,
        by: 'agent',
        status: 'active',
      });

      const filesSection =
        fileIndex.length > 0
          ? `\n\nFiles (read with ${READ_SKILL_FILE}):\n${fileIndex
              .map((f) => `- ${f.path} (${f.size} B, ${f.mime})`)
              .join('\n')}`
          : '';
      return `## Skill: ${fresh.name}\n${fillSkillInstructions(fresh)}${filesSection}`;
    },
    async readFile(args) {
      return readActiveSkillFile(this.active, args?.path);
    },
    submitOutput: (() => {
      let outputTries = 0;
      return async (args: unknown, oIo?: { conversationId?: string }) =>
        submitSkillOutput(runtime.active, args, ++outputTries, oIo?.conversationId);
    })(),
  };

  const anyHasFiles = selection.included.some((s) => (s.files?.length ?? 0) > 0);
  const anyHasOutput = selection.included.some((s) => s.output && s.output.format !== 'text');
  const declaredMcpDefs: Anthropic.Tool[] = [];
  if (selection.included.some((s) => (s.requires?.mcp?.length ?? 0) > 0)) {
    const needed = new Set<string>();
    for (const sk of selection.included) {
      for (const name of declaredMcpToolNames(sk) ?? []) needed.add(name);
    }
    for (const def of mcpRegistry.toolDefs()) {
      if (needed.has(def.name)) declaredMcpDefs.push(def as Anthropic.Tool);
    }
  }
  const extraTools: Anthropic.Tool[] = [
    ...(anyHasFiles ? [READ_SKILL_FILE_TOOL_DEF] : []),
    ...(anyHasOutput ? [outputToolDef(null)] : []),
    ...declaredMcpDefs,
  ];
  return {
    block: selection.block,
    tools: [USE_SKILL_TOOL_DEF, ...extraTools],
    runtime,
    overflow: selection.overflow,
  };
}

function declaredMcpToolNames(active: Skill): Set<string> | null {
  const mcpReqs = active.requires?.mcp ?? [];
  if (mcpReqs.length === 0) return null;
  const allowed = new Set<string>();
  const servers = mcpRegistry.getServers();
  for (const req of mcpReqs) {
    const srv = servers.find(
      (s) =>
        s.id === req.serverId ||
        s.slug === req.serverId ||
        s.name.toLowerCase() === req.serverId.toLowerCase(),
    );
    const slug = srv?.slug || mcpRegistry.serverSlug(req.serverId) || req.serverId;
    for (const t of req.tools ?? []) {
      allowed.add(`mcp__${slug}__${t.name}`);
    }
  }
  return allowed;
}

export function scopeTools<T extends { name: string }>(active: Skill | null, tools: T[]): T[] {
  const hasBundleFiles = Boolean(active && (active.files?.length ?? 0) > 0);
  const hasOutput = Boolean(active && active.output && active.output.format !== 'text');
  const withoutUnscopedFileTool = hasBundleFiles
    ? tools
    : tools.filter((t) => t.name !== READ_SKILL_FILE);

  const declaredMcp = active ? declaredMcpToolNames(active) : null;
  let scoped = withoutUnscopedFileTool.filter((t) => {
    if (t.name === SKILL_OUTPUT) return hasOutput;
    if (!t.name.startsWith('mcp__')) return true;
    if (!active || !declaredMcp) return !active ? true : (active.allowedTools?.includes(t.name) ?? false);
    return declaredMcp.has(t.name);
  });

  if (hasOutput && active) {
    const exactOutputDef = outputToolDef(active) as unknown as T;
    const withoutGeneric = scoped.filter((t) => t.name !== SKILL_OUTPUT);
    scoped = [...withoutGeneric, exactOutputDef];
  }

  if (!active || active.kind !== 'tools' || !active.allowedTools?.length) {
    return scoped;
  }
  const allow = new Set(active.allowedTools);
  return scoped.filter(
    (t) =>
      allow.has(t.name) ||
      Boolean(declaredMcp?.has(t.name)) ||
      t.name === USE_SKILL ||
      (hasBundleFiles && t.name === READ_SKILL_FILE) ||
      (hasOutput && t.name === SKILL_OUTPUT) ||
      t.name === 'task_complete',
  );
}
