import React, { useCallback, useEffect, useState } from 'react';
import { SettingRow } from '../components/SettingRow';
import { ProviderForm } from '../../shared/ui/ProviderForm';
import type { ProviderEntry, PublicEntry, PublicState, Slot } from '../../shared/providers/types';
import { pickDefault, type ModelInfo } from '../../shared/providers/models';
import { SLOTS, SLOT_KIND } from '../../shared/providers/types';
import {
  autoAssignSlots,
  catalogFor,
  entriesForSlot,
  getProviders,
  listProviderModels,
  providerLabel,
  removeProvider,
  saveProvider,
  setSlotChoice,
  signInProvider,
  testProvider,
} from '../../shared/providers/client';

const SLOT_LABEL: Record<Slot, { title: string; help: string }> = {
  chat: { title: 'Chat', help: 'Answers in the side panel and the new-tab page.' },
  agent: { title: 'Agent', help: 'Browser tasks that click, type and navigate for you.' },
  fast: { title: 'Fast', help: 'Quick helpers: suggestions, follow-ups, tab digests, rewrites.' },
  vision: { title: 'Vision', help: 'Turns that include screenshots or attached images.' },
  image: { title: 'Image generation', help: 'Used by the "generate image" tool. Shown only when a provider can make images.' },
  speech: { title: 'Speech (text to voice)', help: 'Reads answers aloud.' },
  transcription: { title: 'Transcription (voice to text)', help: 'Turns recorded audio into text.' },
};

export const Providers: React.FC = () => {
  const [state, setState] = useState<PublicState | null>(null);
  const [editing, setEditing] = useState<PublicEntry | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, { ok: boolean; text: string }>>({});
  // A provider picked for a slot whose model id the user still has to type.
  const [pending, setPending] = useState<Partial<Record<Slot, string>>>({});

  // Models fetched with each saved provider's key, for the slot pickers.
  const [fetched, setFetched] = useState<Record<string, ModelInfo[]>>({});
  const ensureModels = useCallback(async (entryId: string) => {
    if (!entryId) return;
    const res = await listProviderModels({ id: entryId });
    if (res.ok && res.data) setFetched((f) => ({ ...f, [entryId]: res.data!.models }));
  }, []);

  const refresh = useCallback(async () => {
    const res = await getProviders();
    if (res.ok && res.data) setState(res.data);
    else setError(res.message ?? "Couldn't load providers");
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Fetch each saved provider's model list once, so slot pickers can offer real models.
  useEffect(() => {
    for (const e of state?.entries ?? []) if (!fetched[e.id]) void ensureModels(e.id);
  }, [state?.entries.map((e) => e.id).join(',')]);

  const onSubmit = async (entry: Omit<ProviderEntry, 'status'>, secrets: Record<string, string>, languageModelId: string, models: ModelInfo[]) => {
    setBusy(true);
    setError(null);
    const isNew = editing === 'new';
    const res = await saveProvider(entry, secrets);
    if (!res.ok || !res.data) {
      setError(res.message ?? "Couldn't save, try again");
      setBusy(false);
      return;
    }
    let next = res.data;
    if (isNew) next = await autoAssignSlots(next, entry.id, languageModelId, models);
    setState(next);
    setEditing(null);
    setBusy(false);
  };

  const onSignIn = async (providerId: string) => {
    setBusy(true);
    setError(null);
    const res = await signInProvider(providerId);
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.message ?? 'Sign-in failed');
      return;
    }
    setState(res.data);
    setEditing(null);
  };

  const onTest = async (id: string) => {
    setNotes((n) => ({ ...n, [id]: { ok: true, text: 'Testing…' } }));
    const res = await testProvider(id);
    if (res.data) setState(res.data);
    setNotes((n) => ({ ...n, [id]: { ok: res.ok, text: res.message ?? (res.ok ? 'Works' : 'Failed') } }));
  };

  const onRemove = async (id: string) => {
    const res = await removeProvider(id);
    if (res.data) setState(res.data);
  };

  const onSlot = async (slot: Slot, entryId: string, modelId: string) => {
    const res = entryId && modelId ? await setSlotChoice(slot, { entryId, modelId }) : await setSlotChoice(slot, null);
    if (res.ok && res.data) setState(res.data);
    else if (res.message) setError(res.message);
  };

  if (!state) {
    return <p data-testid="providers-loading">{error ?? 'Loading providers…'}</p>;
  }

  const renderSlot = (slot: Slot) => {
          const options = entriesForSlot(state, slot);
          const choice = state.slots[slot];
          const kind = SLOT_KIND[slot];
          const shownEntryId = pending[slot] ?? choice?.entryId ?? '';
          const known = fetched[shownEntryId]?.filter((m) => m.kind === kind).map((m) => m.id) ?? catalogFor(state.entries.find((e) => e.id === shownEntryId)?.provider ?? '')?.knownModels[kind] ?? [];
          return (
            <SettingRow key={slot} title={SLOT_LABEL[slot].title} description={SLOT_LABEL[slot].help}>
              {options.length === 0 ? (
                <span data-testid={`slot-${slot}-none`} style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  No provider supports {kind === 'language' ? 'chat' : kind} — add one above
                </span>
              ) : (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <select
                    className="options-select"
                    data-testid={`slot-${slot}-provider`}
                    aria-label={`${SLOT_LABEL[slot].title} provider`}
                    value={shownEntryId}
                    onChange={(ev) => {
                      const entryId = ev.target.value;
                      const first = pickDefault(fetched[entryId] ?? [], kind) ?? catalogFor(state.entries.find((x) => x.id === entryId)?.provider ?? '')?.knownModels[kind]?.[0] ?? '';
                      if (!entryId) {
                        setPending((p) => ({ ...p, [slot]: undefined }));
                        void onSlot(slot, '', '');
                      } else if (first) {
                        setPending((p) => ({ ...p, [slot]: undefined }));
                        void onSlot(slot, entryId, choice?.entryId === entryId ? choice.modelId : first);
                      } else {
                        // No model list for this provider/kind: ask for the id before saving the slot.
                        setPending((p) => ({ ...p, [slot]: entryId }));
                      }
                    }}
                  >
                    <option value="">(none)</option>
                    {options.map((e) => (
                      <option key={e.id} value={e.id}>
                        {providerLabel(e.provider)}
                      </option>
                    ))}
                  </select>
                  {shownEntryId && (
                    <>
                      <input
                        className="options-input"
                        data-testid={`slot-${slot}-model`}
                        aria-label={`${SLOT_LABEL[slot].title} model`}
                        list={`models-${slot}`}
                        placeholder="model id"
                        defaultValue={choice?.entryId === shownEntryId ? choice.modelId : ''}
                        key={`${shownEntryId}:${choice?.modelId ?? ''}`}
                        onBlur={(ev) => {
                          const v = ev.target.value.trim();
                          if (v && (v !== choice?.modelId || shownEntryId !== choice?.entryId)) {
                            setPending((p) => ({ ...p, [slot]: undefined }));
                            void onSlot(slot, shownEntryId, v);
                          }
                        }}
                      />
                      <datalist id={`models-${slot}`}>
                        {known.map((m) => (
                          <option key={m} value={m} />
                        ))}
                      </datalist>
                    </>
                  )}
                </div>
              )}
            </SettingRow>
          );
  };

  return (
    <div data-testid="providers">
      <div className="settings-card">
        <SettingRow
          title="Providers"
          description="Add any provider the Vercel AI SDK supports with your own key. Secrets are stored only on this computer and are never shown again."
        >
          <button type="button" className="secondary-btn" data-testid="provider-add" onClick={() => setEditing('new')} disabled={editing !== null}>
            Add provider
          </button>
        </SettingRow>

        {state.entries.length === 0 && editing === null && (
          <p data-testid="providers-empty" style={{ padding: '0 16px 12px', color: 'var(--text-secondary)' }}>
            No provider yet. Add one to start chatting.
          </p>
        )}

        {state.entries.map((e) => (
          <div key={e.id} data-testid={`provider-${e.id}`} className="setting-row" style={{ alignItems: 'center' }}>
            <div className="setting-info">
              <span className="setting-title">{providerLabel(e.provider)}</span>
              <p className="setting-description">
                {catalogFor(e.provider)?.kinds.join(' · ')}
                {Object.values(e.secrets).some((s) => s.configured) ? ` · key ••••${Object.values(e.secrets).find((s) => s.configured)?.last4 ?? ''}` : ' · no key'}
                {e.status === 'error' && e.lastError ? ` · ${e.lastError}` : ''}
              </p>
              {notes[e.id] && (
                <span style={{ fontSize: 13, color: notes[e.id].ok ? 'var(--success, #10b981)' : 'var(--error, #ef4444)' }}>{notes[e.id].text}</span>
              )}
            </div>
            <div className="setting-control" style={{ display: 'flex', gap: 8 }}>
              <span data-testid={`status-${e.id}`} style={{ fontSize: 12 }}>
                {e.status === 'ready' ? '● ready' : e.status === 'error' ? '● error' : '○ not tested'}
              </span>
              <button type="button" className="secondary-btn" onClick={() => onTest(e.id)}>
                Test
              </button>
              <button type="button" className="secondary-btn" onClick={() => setEditing(e)} disabled={editing !== null}>
                Edit
              </button>
              <button type="button" className="secondary-btn" data-testid={`remove-${e.id}`} onClick={() => onRemove(e.id)}>
                Remove
              </button>
            </div>
          </div>
        ))}

        {editing !== null && (
          <div style={{ padding: 16 }}>
            <ProviderForm
              entry={editing === 'new' ? undefined : editing}
              takenIds={state.entries.map((e) => e.id)}
              busy={busy}
              error={error}
              onSubmit={onSubmit}
              loadModels={async (provider, settings, secrets) => {
                const res = await listProviderModels({ provider, settings, secrets });
                return res.ok && res.data?.source === 'api' ? res.data.models : null;
              }}
              onSignIn={onSignIn}
              onCancel={() => {
                setEditing(null);
                setError(null);
              }}
            />
          </div>
        )}
      </div>

      <div className="settings-card" data-testid="slots">
        {renderSlot('chat')}
        <details data-testid="more-slots" style={{ padding: '0 16px 12px' }}>
          <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--text-secondary)', padding: '8px 0' }}>
            Use different models for other tasks (agent, quick helpers, images, voice)
          </summary>
          {SLOTS.filter((s) => s !== 'chat').map((s) => (
            <React.Fragment key={s}>{renderSlot(s)}</React.Fragment>
          ))}
        </details>
      </div>
    </div>
  );
};
