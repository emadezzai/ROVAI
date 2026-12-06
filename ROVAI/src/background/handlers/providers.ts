import { z } from 'zod';
import { createScopedLogger } from '../../shared/logger';
import { MSG } from '../../shared/ipc/types';
import { SLOTS } from '../../shared/providers/types';
import { publicState, removeEntry, saveEntry, setSlot } from '../llm/providers/store';
import { testEntry } from '../llm/providers/test-entry';
import { signIn } from '../llm/providers/oauth';
import { listModels } from '../llm/providers/model-list';
import { loadSecrets, loadState } from '../llm/providers/store';

const log = createScopedLogger('handlers/providers');

const SaveSchema = z.object({
  entry: z.unknown(),
  /** Secret fields by name; omitted or empty-string fields are left unchanged / cleared respectively. */
  secrets: z.record(z.string(), z.string().max(4000)).default({}),
});
const IdSchema = z.object({ id: z.string().min(1).max(64), modelId: z.string().max(200).optional() });
const SlotSchema = z.object({
  slot: z.enum(SLOTS as unknown as [string, ...string[]]),
  choice: z
    .object({
      entryId: z.string().min(1),
      modelId: z.string().min(1).max(200),
      providerOptions: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
    })
    .nullable(),
});

const bad = (message: string) => ({ ok: false, code: 'invalid-payload', message });

export async function handle(
  msg: { type: string; payload?: unknown },
  _sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  log.debug(`providers ${msg.type}`);
  switch (msg.type) {
    case MSG.PROVIDERS_GET:
      return { ok: true, data: await publicState() };

    case MSG.PROVIDERS_SAVE: {
      const p = SaveSchema.safeParse(msg.payload);
      if (!p.success) return bad('Invalid provider payload');
      const res = await saveEntry(p.data.entry, p.data.secrets);
      return res.ok ? { ok: true, data: await publicState() } : bad(res.message);
    }

    case MSG.PROVIDERS_REMOVE: {
      const p = IdSchema.safeParse(msg.payload);
      if (!p.success) return bad('Invalid id');
      await removeEntry(p.data.id);
      return { ok: true, data: await publicState() };
    }

    case MSG.PROVIDERS_SET_SLOT: {
      const p = SlotSchema.safeParse(msg.payload);
      if (!p.success) return bad('Invalid slot payload');
      const res = await setSlot(p.data.slot as (typeof SLOTS)[number], p.data.choice);
      return res.ok ? { ok: true, data: await publicState() } : bad(res.message);
    }

    case MSG.PROVIDERS_TEST: {
      const p = IdSchema.safeParse(msg.payload);
      if (!p.success) return bad('Invalid id');
      const res = await testEntry(p.data.id, p.data.modelId);
      return { ...res, data: await publicState() };
    }

    case MSG.PROVIDERS_SIGN_IN: {
      const p = z.object({ provider: z.string().min(1).max(64) }).safeParse(msg.payload);
      if (!p.success) return bad('Invalid provider');
      const res = await signIn(p.data.provider);
      return res.ok ? { ok: true, data: await publicState(), entryId: res.entryId } : bad(res.message);
    }

    case MSG.PROVIDERS_LIST_MODELS: {
      // Either a saved entry (`id`) or an unsaved form (`provider` + settings + secrets). The key only ever
      // goes to that provider's own documented endpoint (or the baseURL the user set for it).
      const p = z
        .object({
          id: z.string().max(64).optional(),
          provider: z.string().max(64).optional(),
          settings: z.record(z.string(), z.unknown()).default({}),
          secrets: z.record(z.string(), z.string().max(4000)).default({}),
        })
        .safeParse(msg.payload);
      if (!p.success || (!p.data.id && !p.data.provider)) return bad('Invalid payload');
      let provider = p.data.provider ?? '';
      let settings: Record<string, unknown> = p.data.settings;
      let secrets: Record<string, string> = p.data.secrets;
      if (p.data.id) {
        const [state, all] = await Promise.all([loadState(), loadSecrets()]);
        const entry = state.entries.find((e) => e.id === p.data.id);
        if (!entry) return bad('Unknown provider entry');
        provider = entry.provider;
        settings = entry.settings;
        secrets = { ...(all[entry.id] ?? {}), ...Object.fromEntries(Object.entries(p.data.secrets).filter(([, v]) => v)) };
      }
      const res = await listModels(provider, settings, secrets);
      return res.ok ? { ok: true, data: { models: res.models, source: res.source } } : bad(res.message);
    }

    default:
      return bad(`Unknown providers message: ${msg.type}`);
  }
}
