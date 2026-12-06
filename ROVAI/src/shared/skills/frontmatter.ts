import type { Skill, SkillInvocation } from './schema';

export interface ParsedSkillMd {
  slug?: string;
  name?: string;
  description?: string;
  invocation?: SkillInvocation;
  kind?: 'prompt' | 'tools';
  model?: string;
  body: string;
}

function needsFolding(val: string): boolean {
  return val.includes('\n') || val.includes(': ') || val.startsWith('#') || val.startsWith('"');
}

export function toSkillMd(skill: Pick<Skill, 'slug' | 'name' | 'description' | 'invocation' | 'kind' | 'model' | 'instructions'>): string {
  const lines: string[] = ['---'];
  lines.push(`name: ${skill.name}`);
  lines.push(`slug: ${skill.slug}`);
  if (skill.description) {
    if (needsFolding(skill.description)) {
      lines.push('description: >-');
      for (const l of skill.description.split('\n')) {
        lines.push(`  ${l}`);
      }
    } else {
      lines.push(`description: ${skill.description}`);
    }
  } else {
    lines.push('description: ""');
  }
  lines.push(`invocation: ${skill.invocation}`);
  if (skill.kind && skill.kind !== 'prompt') lines.push(`kind: ${skill.kind}`);
  if (skill.model) lines.push(`model: ${skill.model}`);
  lines.push('---');
  lines.push('');
  lines.push(skill.instructions || '');
  return lines.join('\n');
}

export function fromSkillMd(text: string): ParsedSkillMd {
  const raw = String(text || '').replace(/\r\n/g, '\n');
  if (!raw.startsWith('---\n') && raw.trim() !== '---') {
    return { body: raw.trim() };
  }
  const endIdx = raw.indexOf('\n---', 3);
  if (endIdx < 0) {
    return { body: raw.trim() };
  }

  const fmBlock = raw.slice(4, endIdx);
  const body = raw.slice(endIdx + 4).replace(/^\n+/, '').trimEnd();

  const meta: Record<string, string> = {};
  const lines = fmBlock.split('\n');
  let activeKey: string | null = null;
  let foldMode: '>' | '|' | null = null;
  let buf: string[] = [];

  const flush = () => {
    if (activeKey && foldMode) {
      meta[activeKey] = foldMode === '>' ? buf.join(' ').trim() : buf.join('\n').trim();
    }
    activeKey = null;
    foldMode = null;
    buf = [];
  };

  for (const line of lines) {
    if (foldMode && (line.startsWith('  ') || line.startsWith('\t') || line === '')) {
      buf.push(line.replace(/^ {1,2}|^\t/, ''));
      continue;
    }
    flush();

    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim();
    const val = line.slice(colon + 1).trim();
    if (val === '>' || val === '>-' || val === '|' || val === '|-') {
      activeKey = key;
      foldMode = val.startsWith('>') ? '>' : '|';
      buf = [];
    } else {
      meta[key] = val.replace(/^["']|["']$/g, '');
    }
  }
  flush();

  const out: ParsedSkillMd = { body };
  if (meta.slug) out.slug = meta.slug;
  if (meta.name) out.name = meta.name;
  if (meta.description !== undefined) out.description = meta.description;
  if (meta.invocation === 'both' || meta.invocation === 'user' || meta.invocation === 'agent') {
    out.invocation = meta.invocation;
  }
  if (meta.kind === 'prompt' || meta.kind === 'tools') out.kind = meta.kind;
  if (meta.model) out.model = meta.model;
  return out;
}
