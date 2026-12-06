import { createProviderRegistry } from 'ai';
import { CATALOG } from '../../../shared/providers/catalog.generated';
import { FACTORIES } from './factories.generated';
import { createMiniMaxSpeechModel } from './minimax-speech';
import { loadSecrets, loadState, stateVersion } from './store';
import type { CatalogProvider, Kind, ProviderEntry } from '../../../shared/providers/types';

const KIND_METHOD: Record<Exclude<Kind, 'reranking'>, string> = {
  language: 'languageModel',
  image: 'imageModel',
  speech: 'speechModel',
  transcription: 'transcriptionModel',
  embedding: 'embeddingModel',
  video: 'videoModel',
};

type ProviderLike = Record<string, unknown>;

function noSuchModel(kind: string, id: string): never {
  throw new Error(`No ${kind} model "${id}" for this provider`);
}

/**
 * Builds the provider exactly as its package documents: its own `create*` factory called with the
 * settings named in the package typings. Providers whose constructors are not named `<kind>Model`
 * (Workers AI uses `chat`) are mapped through the catalog's `methods`.
 */
export function buildProvider(entry: ProviderEntry, secrets: Record<string, string>, cat?: CatalogProvider): ProviderLike {
  const catalog = cat ?? CATALOG.find((c) => c.id === entry.provider);
  const factory = FACTORIES[entry.provider];
  if (!catalog || !factory) throw new Error(`Unknown provider "${entry.provider}"`);
  // Secrets can only fill the provider's own secret fields; they never override a visible setting.
  const secretNames = new Set(catalog.settings.filter((f) => f.secret).map((f) => f.name));
  const ownSecrets = Object.fromEntries(Object.entries(secrets).filter(([k]) => secretNames.has(k)));
  const opts: Record<string, unknown> = { ...entry.settings, ...ownSecrets };
  const raw = factory(opts) as ProviderLike;
  const wrapped: ProviderLike = { specificationVersion: raw.specificationVersion };
  for (const [kind, defaultMethod] of Object.entries(KIND_METHOD)) {
    const method = catalog.methods?.[kind as Kind] ?? defaultMethod;
    const fn = raw[method] ?? raw[defaultMethod];
    wrapped[defaultMethod] =
      typeof fn === 'function' ? (id: string) => (fn as (x: string) => unknown).call(raw, id) : (id: string) => noSuchModel(kind, id);
  }
  if (entry.provider === 'minimax') {
    // @ai-sdk/minimax has no speech model; supply MiniMax's documented T2A endpoint (extraKinds in the allowlist).
    wrapped.speechModel = (id: string) =>
      createMiniMaxSpeechModel({ apiKey: opts.apiKey as string | undefined, baseURL: opts.baseURL as string | undefined }, id);
  }
  return wrapped;
}

let cached: { version: number; registry: ReturnType<typeof createProviderRegistry> } | null = null;

/** Registry of every configured entry, addressed `entryId:modelId`. Rebuilt when storage changes. */
export async function getRegistry(): Promise<ReturnType<typeof createProviderRegistry>> {
  const v = stateVersion();
  if (cached && cached.version === v) return cached.registry;
  const [state, secrets] = await Promise.all([loadState(), loadSecrets()]);
  const providers: Record<string, never> = {};
  for (const entry of state.entries) {
    try {
      (providers as Record<string, unknown>)[entry.id] = buildProvider(entry, secrets[entry.id] ?? {});
    } catch {
      /* a broken entry must not take the others down; it shows as an error in settings */
    }
  }
  const registry = createProviderRegistry(providers);
  cached = { version: v, registry };
  return registry;
}

export function resetRegistryForTesting(): void {
  cached = null;
}
