import { z } from 'zod';
import { CATALOG } from '../../../shared/providers/catalog.generated';
import type { ProviderEntry, PublicEntry, PublicState, Slot, SlotChoice, SlotMap } from '../../../shared/providers/types';
import { SLOTS } from '../../../shared/providers/types';

const STATE_KEY = 'providers.v1';
const SECRETS_KEY = 'providers.v1.secrets';

const SettingValueSchema = z.union([z.string(), z.number(), z.boolean(), z.record(z.string(), z.string())]);

const EntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, 'id must be lowercase letters, digits, - or _'),
  provider: z.string().refine((p) => CATALOG.some((c) => c.id === p), 'unknown provider'),
  settings: z.record(z.string(), SettingValueSchema).default({}),
  auth: z.enum(['apiKey', 'oauth']).default('apiKey'),
  status: z.enum(['draft', 'ready', 'error']).default('draft'),
  lastError: z.string().optional(),
});

const SlotChoiceSchema = z.object({
  entryId: z.string(),
  modelId: z.string().min(1),
  providerOptions: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
});

const StateSchema = z.object({
  // Parsed one by one in loadState so a single bad entry never discards the rest.
  entries: z.array(z.unknown()).default([]),
  slots: z.record(z.string(), z.unknown()).default({}),
});

type Secrets = Record<string, Record<string, string>>;
interface StoredState {
  entries: ProviderEntry[];
  slots: SlotMap;
}

let version = 0;
let listenerRegistered = false;

/** Bumped on every write (here or in another extension context); registry caches against it. */
export function stateVersion(): number {
  ensureListener();
  return version;
}

function ensureListener(): void {
  if (listenerRegistered) return;
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
  listenerRegistered = true;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (STATE_KEY in changes || SECRETS_KEY in changes)) version++;
  });
}

function storage(): chrome.storage.LocalStorageArea | null {
  return typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null;
}

export async function loadState(): Promise<StoredState> {
  const area = storage();
  if (!area) return { entries: [], slots: {} };
  const raw = (await area.get(STATE_KEY))[STATE_KEY];
  const parsed = StateSchema.safeParse(raw ?? {});
  if (!parsed.success) return { entries: [], slots: {} };
  const entries = parsed.data.entries.flatMap((e) => {
    const r = EntrySchema.safeParse(e);
    return r.success ? [r.data as ProviderEntry] : [];
  });
  const slots: SlotMap = {};
  for (const slot of SLOTS) {
    const r = SlotChoiceSchema.safeParse(parsed.data.slots[slot]);
    if (r.success && entries.some((e) => e.id === r.data.entryId)) slots[slot] = r.data as SlotChoice;
  }
  return { entries, slots };
}

export async function loadSecrets(): Promise<Secrets> {
  const area = storage();
  if (!area) return {};
  const raw = (await area.get(SECRETS_KEY))[SECRETS_KEY];
  return raw && typeof raw === 'object' ? (raw as Secrets) : {};
}

async function writeState(state: StoredState): Promise<void> {
  await storage()?.set({ [STATE_KEY]: state });
  version++;
}

async function writeSecrets(secrets: Secrets): Promise<void> {
  await storage()?.set({ [SECRETS_KEY]: secrets });
  version++;
}

/** Create or replace an entry. `secrets` only overwrites the fields it names (empty string clears one). */
export async function saveEntry(
  input: unknown,
  secrets: Record<string, string> = {},
): Promise<{ ok: true } | { ok: false; message: string }> {
  const parsed = EntrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'invalid entry' };
  const entry = parsed.data as ProviderEntry;

  const state = await loadState();
  const previous = state.entries.find((e) => e.id === entry.id);
  const others = state.entries.filter((e) => e.id !== entry.id);
  await writeState({ entries: [...others, entry], slots: state.slots });

  const all = await loadSecrets();
  // A stored key is only valid for the endpoint it was entered for: changing the provider or any
  // setting (baseURL, headers, region…) drops it, so it can never be replayed against a new host.
  const endpointChanged = !!previous && (previous.provider !== entry.provider || JSON.stringify(previous.settings) !== JSON.stringify(entry.settings));
  const merged: Record<string, string> = endpointChanged ? {} : { ...(all[entry.id] ?? {}) };
  const allowed = new Set((CATALOG.find((c) => c.id === entry.provider)?.settings ?? []).filter((f) => f.secret).map((f) => f.name));
  for (const [k, v] of Object.entries(secrets)) {
    if (!allowed.has(k)) continue; // only the provider's own secret fields
    if (v === '') delete merged[k];
    else merged[k] = v.trim();
  }
  await writeSecrets({ ...all, [entry.id]: merged });
  return { ok: true };
}

export async function removeEntry(id: string): Promise<void> {
  const state = await loadState();
  const slots: SlotMap = {};
  for (const slot of SLOTS) {
    const c = state.slots[slot];
    if (c && c.entryId !== id) slots[slot] = c;
  }
  await writeState({ entries: state.entries.filter((e) => e.id !== id), slots });
  const all = await loadSecrets();
  delete all[id];
  await writeSecrets(all);
}

export async function setEntryStatus(id: string, status: ProviderEntry['status'], lastError?: string): Promise<void> {
  const state = await loadState();
  const entries = state.entries.map((e) => (e.id === id ? { ...e, status, lastError } : e));
  await writeState({ entries, slots: state.slots });
}

export async function setSlot(slot: Slot, choice: SlotChoice | null): Promise<{ ok: true } | { ok: false; message: string }> {
  const state = await loadState();
  const slots = { ...state.slots };
  if (choice === null) {
    delete slots[slot];
  } else {
    const parsed = SlotChoiceSchema.safeParse(choice);
    if (!parsed.success) return { ok: false, message: 'invalid slot choice' };
    if (!state.entries.some((e) => e.id === choice.entryId)) return { ok: false, message: 'unknown provider entry' };
    slots[slot] = parsed.data as SlotChoice;
  }
  await writeState({ entries: state.entries, slots });
  return { ok: true };
}

/** UI-safe view: secrets never leave the background. */
export async function publicState(): Promise<PublicState> {
  const [state, secrets] = await Promise.all([loadState(), loadSecrets()]);
  const entries: PublicEntry[] = state.entries.map((e) => {
    const cat = CATALOG.find((c) => c.id === e.provider);
    const view: PublicEntry['secrets'] = {};
    for (const field of cat?.settings.filter((s) => s.secret) ?? []) {
      const v = secrets[e.id]?.[field.name];
      view[field.name] = { configured: !!v, last4: v ? v.slice(-4) : null };
    }
    return { ...e, secrets: view };
  });
  return { entries, slots: state.slots };
}
