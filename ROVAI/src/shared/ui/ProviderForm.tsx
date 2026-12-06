import React, { useEffect, useMemo, useState } from 'react';
import './forms.css';
import { CATALOG } from '../providers/catalog.generated';
import type { CatalogField, ProviderEntry, PublicEntry, SettingValue } from '../providers/types';
import { providerLabel, slugFor } from '../providers/client';
import { OAUTH_PROVIDERS } from '../providers/oauth-providers';
import { pickDefault, type ModelInfo } from '../providers/models';

export interface ProviderFormProps {
  /** Existing entry to edit; omit to add a new one. */
  entry?: PublicEntry;
  takenIds: string[];
  /** Pre-selected provider when adding (onboarding preselects the first). */
  initialProvider?: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (entry: Omit<ProviderEntry, 'status'>, secrets: Record<string, string>, languageModelId: string, models: ModelInfo[]) => void;
  /** Fetches the provider's model list with the key typed so far (nothing is saved yet). */
  loadModels?: (provider: string, settings: Record<string, unknown>, secrets: Record<string, string>) => Promise<ModelInfo[] | null>;
  onCancel?: () => void;
  /** Official sign-in (no key to paste) for providers that offer one. */
  onSignIn?: (providerId: string) => void;
}

// Settings a user really has to fill for these providers; everything else sits under "Advanced".
const ESSENTIAL: Record<string, string[]> = {
  azure: ['resourceName'],
  'amazon-bedrock': ['region'],
  'google-vertex': ['project', 'location'],
  'cloudflare-workers-ai': ['accountId'],
  'neon-ai-gateway': ['baseURL'],
  ollama: ['baseURL'],
};

const POPULAR = ['openai', 'anthropic', 'google', 'openrouter', 'deepseek', 'groq', 'minimax'];

const PROVIDERS = [...CATALOG].sort((a, b) => a.id.localeCompare(b.id));

function parseRecord(text: string): Record<string, string> | null {
  if (!text.trim()) return {};
  try {
    const v = JSON.parse(text) as unknown;
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => typeof x === 'string')) {
      return v as Record<string, string>;
    }
  } catch {
    /* fall through */
  }
  return null;
}

/** Fields come straight from the provider package's own settings, with the package's own names. */
export const ProviderForm: React.FC<ProviderFormProps> = ({ entry, takenIds, initialProvider, busy, error, onSubmit, onCancel, onSignIn, loadModels }) => {
  const [providerId, setProviderId] = useState(entry?.provider ?? initialProvider ?? 'openai');
  const cat = useMemo(() => CATALOG.find((c) => c.id === providerId), [providerId]);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const [k, v] of Object.entries(entry?.settings ?? {})) init[k] = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return init;
  });
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [modelId, setModelId] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsState, setModelsState] = useState<'idle' | 'loading' | 'ok' | 'failed'>('idle');

  const secretFields = (cat?.settings ?? []).filter((f) => f.secret);
  const plainFields = (cat?.settings ?? []).filter((f) => !f.secret);
  const hasLanguage = cat?.kinds.includes('language') ?? false;
  const isEssential = (f: CatalogField) => f.required || (ESSENTIAL[providerId] ?? []).includes(f.name);
  const essentialFields = plainFields.filter(isEssential);
  const advancedFields = plainFields.filter((f) => !isEssential(f));

  // Once a key is typed, fetch the provider's models so the user picks instead of typing ids.
  const typedKey = secrets.apiKey ?? '';
  const baseUrlValue = values.baseURL ?? '';
  const canList = (cat?.kinds.includes('language') ?? false) && (typedKey.trim().length >= 8 || !secretFields.some((f) => f.name === 'apiKey'));
  useEffect(() => {
    if (!loadModels || entry || !cat || !canList) return;
    let cancelled = false;
    setModelsState('loading');
    const t = setTimeout(async () => {
      const settingsNow: Record<string, unknown> = baseUrlValue.trim() ? { baseURL: baseUrlValue.trim() } : {};
      const list = await loadModels(cat.id, settingsNow, typedKey.trim() ? { apiKey: typedKey.trim() } : {});
      if (cancelled) return;
      if (!list || list.length === 0) {
        setModels([]);
        setModelsState('failed');
        return;
      }
      setModels(list);
      setModelsState('ok');
      setModelId((cur) => cur || pickDefault(list, 'language') || '');
    }, 700);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [typedKey, baseUrlValue, providerId, canList]);

  const changeProvider = (id: string) => {
    setModels([]);
    setModelsState('idle');
    setProviderId(id);
    setValues({});
    setSecrets({});
    setModelId('');
    setLocalError(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cat) return;
    const settings: Record<string, SettingValue> = {};
    for (const f of plainFields) {
      const raw = (values[f.name] ?? '').trim();
      if (!raw) {
        if (f.required) return setLocalError(`${f.name} is required`);
        continue;
      }
      if (f.type === 'number') {
        const n = Number(raw);
        if (!Number.isFinite(n)) return setLocalError(`${f.name} must be a number`);
        settings[f.name] = n;
      } else if (f.type === 'boolean') settings[f.name] = raw === 'true';
      else if (f.type === 'record') {
        const rec = parseRecord(raw);
        if (!rec) return setLocalError(`${f.name} must be JSON like {"x-header":"value"}`);
        if (Object.keys(rec).length) settings[f.name] = rec;
      } else settings[f.name] = raw;
    }
    const keyField = secretFields.find((f) => f.name === 'apiKey');
    // Saved keys are tied to their endpoint: re-enter the key when any setting changed.
    const settingsChanged = !!entry && JSON.stringify(settings) !== JSON.stringify(entry.settings);
    const keyKept = !!entry?.secrets.apiKey?.configured && !settingsChanged;
    const missingKey = keyField && !secrets.apiKey?.trim() && !keyKept;
    if (missingKey) return setLocalError(settingsChanged ? 'Settings changed — enter the API key again' : 'API key is required');
    if (!entry && hasLanguage && !modelId.trim()) return setLocalError('Enter the chat model id to use');
    setLocalError(null);
    const id = entry?.id ?? slugFor(cat.id, takenIds);
    onSubmit({ id, provider: cat.id, settings, auth: 'apiKey' }, secrets, modelId.trim(), models);
  };

  const renderField = (f: CatalogField) => (
    <label key={f.name} className="rv-field">
      <span className="rv-label">
        {f.name}
        {f.required ? ' *' : ''}
      </span>
      {f.type === 'boolean' ? (
        <select className="rv-select" value={values[f.name] ?? ''} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}>
          <option value="">(default)</option>
          <option value="true">true</option>
          <option value="false">false</option>
        </select>
      ) : (
        <input
          className="rv-input"
          data-testid={`field-${f.name}`}
          type={f.type === 'number' ? 'number' : 'text'}
          value={values[f.name] ?? ''}
          placeholder={f.type === 'record' ? '{"header":"value"}' : ''}
          onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
        />
      )}
      {f.doc && <span className="rv-help">{f.doc}</span>}
    </label>
  );

  const popular = POPULAR.filter((id) => CATALOG.some((c) => c.id === id));

  return (
    <form onSubmit={submit} className="rv-stack" data-testid="provider-form">
      {!entry && (
        <div className="rv-field">
          <span className="rv-label" id="provider-chips-label">Provider</span>
          <div className="rv-chips" role="group" aria-labelledby="provider-chips-label">
            {popular.map((id) => (
              <button key={id} type="button" className="rv-chip" aria-pressed={providerId === id} onClick={() => changeProvider(id)}>
                {providerLabel(id)}
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="rv-field">
        <span className="rv-label">{entry ? 'Provider' : <small>…or choose any of the {PROVIDERS.length} supported</small>}</span>
        <select className="rv-select" data-testid="provider-select" value={providerId} disabled={!!entry} onChange={(e) => changeProvider(e.target.value)}>
          {PROVIDERS.map((p) => (
            <option key={p.id} value={p.id}>
              {providerLabel(p.id)} — {p.kinds.join(', ')}
            </option>
          ))}
        </select>
        {cat && (
          <a className="rv-link rv-help" href={cat.docsUrl} target="_blank" rel="noopener noreferrer">
            How {providerLabel(cat.id)} is set up →
          </a>
        )}
      </label>

      {!entry && onSignIn && OAUTH_PROVIDERS[providerId] && (
        <div className="rv-field">
          <button type="button" className="rv-btn" data-testid="provider-sign-in" disabled={busy} onClick={() => onSignIn(providerId)}>
            Sign in with {OAUTH_PROVIDERS[providerId].label}
          </button>
          <span className="rv-help">Opens {OAUTH_PROVIDERS[providerId].label}'s own sign-in and saves {OAUTH_PROVIDERS[providerId].grants}. Or paste a key below.</span>
        </div>
      )}

      {secretFields.map((f) => (
        <label key={f.name} className="rv-field">
          <span className="rv-label">
            {f.name === 'apiKey' ? 'API key' : f.name}
            {entry?.secrets[f.name]?.configured && <small>saved ••••{entry.secrets[f.name].last4 ?? ''}</small>}
          </span>
          <input
            className="rv-input"
            data-testid={`secret-${f.name}`}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={secrets[f.name] ?? ''}
            placeholder={entry?.secrets[f.name]?.configured ? 'Leave empty to keep the saved key' : 'Paste your key'}
            onChange={(e) => setSecrets({ ...secrets, [f.name]: e.target.value })}
          />
        </label>
      ))}

      {essentialFields.map(renderField)}

      {!entry && hasLanguage && (
        <label className="rv-field">
          <span className="rv-label">
            Chat model
            {modelsState === 'loading' && <small>loading models…</small>}
            {modelsState === 'ok' && <small>{models.filter((m) => m.kind === 'language').length} available</small>}
          </span>
          <input
            className="rv-input"
            data-testid="model-input"
            list="provider-form-models"
            value={modelId}
            placeholder={cat?.knownModels.language?.[0] ?? 'Filled in once your key is entered'}
            onChange={(e) => setModelId(e.target.value)}
          />
          <datalist id="provider-form-models">
            {(models.length ? models.filter((m) => m.kind === 'language').map((m) => m.id) : cat?.knownModels.language ?? []).map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          {modelsState === 'failed' && <span className="rv-help">Couldn't load the model list — type the model id.</span>}
        </label>
      )}

      {advancedFields.length > 0 && (
        <details className="rv-details" data-testid="provider-advanced">
          <summary>Advanced settings</summary>
          <div className="rv-stack" style={{ marginTop: 10 }}>{advancedFields.map(renderField)}</div>
        </details>
      )}

      {(localError || error) && (
        <div role="alert" className="rv-error" data-testid="provider-error">
          {localError || error}
        </div>
      )}

      <div className="rv-row">
        <button type="submit" className="rv-btn rv-btn--primary" data-testid="provider-save" disabled={busy}>
          {busy ? 'Saving…' : entry ? 'Save changes' : 'Add provider'}
        </button>
        {onCancel && (
          <button type="button" className="rv-btn rv-btn--quiet" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};
