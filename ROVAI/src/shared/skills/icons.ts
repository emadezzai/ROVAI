export const SKILL_ICON_KEYS = [
  'doc-text',
  'search',
  'table',
  'globe',
  'steps',
  'file',
  'edit',
  'list',
  'lightbulb',
  'chat',
  'slash',
  'code',
  'pin',
  'puzzle',
] as const;

export type SkillIconKey = (typeof SKILL_ICON_KEYS)[number];

const ICON_SET = new Set<string>(SKILL_ICON_KEYS);

/** Maps any stored emoji or unknown icon key to a valid line-icon key without mutating storage. */
export function iconKey(raw?: string | null): SkillIconKey {
  if (raw && ICON_SET.has(raw)) return raw as SkillIconKey;
  return 'doc-text';
}
