import type {
  Skill,
  SkillFileRef,
  SkillInvocation,
  SkillMcpReq,
  SkillStep,
  SkillSurfaces,
} from '../../../shared/skills/schema';
import type { SkillOutputDef } from '../../../shared/skills/output';
import type { SkillFileRecord } from '../../../shared/skills/files';

export interface SkillDraft {
  id?: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  invocation: SkillInvocation;
  kind: 'prompt' | 'tools' | 'workflow';
  instructions: string;
  userTemplate: string;
  allowedTools: string[];
  steps: SkillStep[];
  model: string;
  matches: string[];
  excludeMatches: string[];
  siteOnly: boolean;
  suggest: boolean;
  surfaces: SkillSurfaces;
  files: SkillFileRef[];
  requires: { mcp: SkillMcpReq[] };
  output: SkillOutputDef;
  builtin?: boolean;
  enabled: boolean;
  updatedAt?: number;
}

export interface SkillDetailProps {
  draft: SkillDraft | null;
  isNew: boolean;
  saving: boolean;
  saveStatus: 'idle' | 'saved' | 'error';
  saveErrorMsg: string | null;
  fieldErrors: {
    slug?: string;
    name?: string;
    description?: string;
    instructions?: string;
    matches?: string;
    surfaces?: string;
    steps?: string;
    output?: string;
  };
  inlineUsedCount?: number;
  ntpUsedCount?: number;
  fileRecords?: SkillFileRecord[];
  onFilesChanged?: (nextFiles: SkillFileRef[], nextRecords: SkillFileRecord[]) => void;
  onChange: (next: SkillDraft) => void;
  onSave: () => void;
  onToggleEnabled: (enabled: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onRecordSteps?: () => void;
  onTestRunWorkflow?: () => void;
  onRestored?: (skill: Skill) => void;
}

export const INVOCATION_OPTIONS: Array<{ value: SkillInvocation; label: string; help: string }> = [
  {
    value: 'both',
    label: 'You and the agent',
    help: 'Listed in the slash menu and in the catalog the agent reads each turn.',
  },
  {
    value: 'user',
    label: 'Only you',
    help: '"Only you" keeps it out of the agent\'s list; it still works as /slug.',
  },
  {
    value: 'agent',
    label: 'Only the agent',
    help: 'Hidden from the slash menu; the agent invokes it automatically when relevant.',
  },
];
