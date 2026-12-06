import { CATALOG } from '../../../shared/providers/catalog.generated';
import { getRegistry } from './registry';
import { loadState } from './store';
import type { Kind, ProviderEntry, Slot, SlotChoice } from '../../../shared/providers/types';
import { SLOT_KIND } from '../../../shared/providers/types';

export interface ResolvedSlot {
  slot: Slot;
  entryId: string;
  modelId: string;
  providerId: string;
  choice: SlotChoice;
  // The AI SDK model object for this slot's kind.
  model: unknown;
}

/** Entries that can serve a kind, from the catalog (never hard-coded in the UI). */
export async function capableEntries(kind: Kind): Promise<ProviderEntry[]> {
  const { entries } = await loadState();
  return entries.filter((e) => CATALOG.find((c) => c.id === e.provider)?.kinds.includes(kind));
}

export async function resolveSlot(slot: Slot): Promise<ResolvedSlot | null> {
  const state = await loadState();
  const choice = state.slots[slot];
  if (!choice) return null;
  const entry = state.entries.find((e) => e.id === choice.entryId);
  if (!entry) return null;
  const kind = SLOT_KIND[slot];
  if (!CATALOG.find((c) => c.id === entry.provider)?.kinds.includes(kind)) return null;
  const registry = await getRegistry();
  const ref = `${entry.id}:${choice.modelId}`;
  const model =
    kind === 'language'
      ? registry.languageModel(ref as never)
      : kind === 'image'
        ? registry.imageModel(ref as never)
        : kind === 'speech'
          ? registry.speechModel(ref as never)
          : registry.transcriptionModel(ref as never);
  return { slot, entryId: entry.id, modelId: choice.modelId, providerId: entry.provider, choice, model };
}

/** Whether a slot can currently be served — used to decide which tools the model is offered. */
export async function hasSlot(slot: Slot): Promise<boolean> {
  return (await resolveSlot(slot).catch(() => null)) !== null;
}
