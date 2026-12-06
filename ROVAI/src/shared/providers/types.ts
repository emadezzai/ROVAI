export type Kind = 'language' | 'image' | 'speech' | 'transcription' | 'embedding' | 'video' | 'reranking';

export interface CatalogField {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'record';
  required: boolean;
  secret: boolean;
  doc: string;
}

export interface CatalogProvider {
  id: string;
  npm: string;
  /** Import path actually bundled (a browser-safe entry point of `npm`). */
  entry: string;
  version: string;
  factory: string;
  kinds: Kind[];
  /** Providers whose model constructor is not the standard `<kind>Model` (e.g. Workers AI `chat`). */
  methods?: Partial<Record<Kind, string>>;
  settings: CatalogField[];
  knownModels: Partial<Record<Kind, string[]>>;
  docsUrl: string;
}

export type Slot = 'chat' | 'agent' | 'fast' | 'vision' | 'image' | 'speech' | 'transcription';

export const SLOTS: readonly Slot[] = ['chat', 'agent', 'fast', 'vision', 'image', 'speech', 'transcription'];

export const SLOT_KIND: Record<Slot, Kind> = {
  chat: 'language',
  agent: 'language',
  fast: 'language',
  vision: 'language',
  image: 'image',
  speech: 'speech',
  transcription: 'transcription',
};

export type SettingValue = string | number | boolean | Record<string, string>;

export interface ProviderEntry {
  /** Unique, URL-safe label chosen by the user ("openai", "work-azure"). Never contains ':'. */
  id: string;
  /** Catalog id (`openai`, `anthropic`, …). */
  provider: string;
  /** Non-secret settings, named exactly like the provider package's settings. */
  settings: Record<string, SettingValue>;
  auth: 'apiKey' | 'oauth';
  status: 'draft' | 'ready' | 'error';
  lastError?: string;
}

export interface SlotChoice {
  entryId: string;
  modelId: string;
  /** Passed through to the AI SDK as `providerOptions` (documented per provider). */
  providerOptions?: Record<string, Record<string, unknown>>;
}

export type SlotMap = Partial<Record<Slot, SlotChoice>>;

/** What the UI may see: secrets are replaced by a configured flag and last four characters. */
export interface PublicEntry extends ProviderEntry {
  secrets: Record<string, { configured: boolean; last4: string | null }>;
}

export interface PublicState {
  entries: PublicEntry[];
  slots: SlotMap;
}
