import { register } from './registry';
import type { ToolContext } from './context';
import {
  digestStaleTabs,
  findStaleTabs,
  saveCheckpoint,
  restoreCheckpoint,
  listDigests,
  listCheckpoints,
} from '../autophagy';

interface TabDigestArgs {
  action: 'scan' | 'digest' | 'save_checkpoint' | 'restore_checkpoint' | 'list';
  min_idle_hours?: number;
  close_tabs?: boolean;
  name?: string;
  checkpoint_id?: string;
}

export const TAB_DIGEST_SCHEMA = {
  description:
    'Manage stale tabs and session checkpoints. "scan" lists tabs idle beyond a threshold; ' +
    '"digest" summarizes them into a note (and optionally closes them); ' +
    '"save_checkpoint"/"restore_checkpoint" snapshot and reopen a tab set; "list" shows saved items.',
  input_schema: {
    type: 'object' as const,
    properties: {
      action: {
        type: 'string',
        enum: ['scan', 'digest', 'save_checkpoint', 'restore_checkpoint', 'list'],
      },
      min_idle_hours: { type: 'number', default: 24 },
      close_tabs: { type: 'boolean', default: true },
      name: { type: 'string', description: 'checkpoint name for save_checkpoint' },
      checkpoint_id: { type: 'string', description: 'id for restore_checkpoint' },
    },
    required: ['action'],
  },
};

export async function tabDigestHandler(args: TabDigestArgs, _ctx: ToolContext): Promise<unknown> {
  switch (args.action) {
    case 'scan': {
      const stale = await findStaleTabs((args.min_idle_hours ?? 24) * 3_600_000);
      return {
        ok: true,
        count: stale.length,
        tabs: stale.map((t) => ({ id: t.id, url: t.url, title: t.title })),
      };
    }
    case 'digest':
      return digestStaleTabs(args.min_idle_hours ?? 24, args.close_tabs ?? true);
    case 'save_checkpoint':
      return saveCheckpoint(args.name ?? '');
    case 'restore_checkpoint':
      return args.checkpoint_id
        ? restoreCheckpoint(args.checkpoint_id)
        : { ok: false, error: 'checkpoint_id required' };
    case 'list':
      return { ok: true, digests: await listDigests(), checkpoints: await listCheckpoints() };
    default:
      return { ok: false, error: `unknown action: ${args.action}` };
  }
}

register('tab_digest', TAB_DIGEST_SCHEMA, tabDigestHandler);
