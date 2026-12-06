import React, { useEffect, useState } from 'react';
import { ProviderForm } from '../../shared/ui/ProviderForm';
import type { ProviderEntry, PublicState } from '../../shared/providers/types';
import { autoAssignSlots, getProviders, listProviderModels, saveProvider, testProvider } from '../../shared/providers/client';
import type { ModelInfo } from '../../shared/providers/models';
import { CheckIcon } from '../components/Icons';

export interface ProviderStepProps {
  onSaved?: (entryId: string) => void;
}

export const Provider: React.FC<ProviderStepProps> = ({ onSaved }) => {
  const [state, setState] = useState<PublicState | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void getProviders().then((r) => r.ok && r.data && setState(r.data));
  }, []);

  const submit = async (entry: Omit<ProviderEntry, 'status'>, secrets: Record<string, string>, languageModelId: string, models: ModelInfo[]) => {
    setStatus('saving');
    setMessage(null);
    const saved = await saveProvider(entry, secrets);
    if (!saved.ok || !saved.data) {
      setStatus('error');
      setMessage(saved.message ?? "Couldn't save, try again");
      return;
    }
    const assigned = await autoAssignSlots(saved.data, entry.id, languageModelId, models);
    setState(assigned);
    const test = await testProvider(entry.id, languageModelId);
    setStatus(test.ok ? 'saved' : 'error');
    setMessage(test.ok ? test.message ?? 'Connected' : `Saved, but the test failed: ${test.message}`);
    if (test.ok) onSaved?.(entry.id);
  };

  return (
    <section className="ob-step" data-testid="step-provider">
      <div className="ob-copy">
        <h1 className="ob-title">Bring your own model.</h1>
        <p className="ob-lede">
          Pick a provider and paste your API key. ROVAI loads the model list and chooses a good one for you. Your key stays on this computer and is never shown again.
        </p>
        <p className="ob-note">You can add more providers later in Settings.</p>
      </div>
      <div className="ob-stage">
        {status === 'saved' ? (
          <div className="ob-success" data-testid="provider-saved" role="status">
            <span className="ob-success-mark"><CheckIcon size={22} /></span>
            <div>
              <strong>You're connected</strong>
              <span className="ob-list-text">{message}</span>
            </div>
          </div>
        ) : (
          <ProviderForm
            takenIds={state?.entries.map((e) => e.id) ?? []}
            initialProvider="openai"
            busy={status === 'saving'}
            error={status === 'error' ? message : null}
            onSubmit={submit}
            loadModels={async (provider, settings, secrets) => {
              const res = await listProviderModels({ provider, settings, secrets });
              return res.ok && res.data?.source === 'api' ? res.data.models : null;
            }}
          />
        )}
      </div>
    </section>
  );
};
