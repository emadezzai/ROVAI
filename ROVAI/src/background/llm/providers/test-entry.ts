import { generateText } from 'ai';
import type { LanguageModel } from 'ai';
import { toGatewayError } from '../gateway';
import { CATALOG } from '../../../shared/providers/catalog.generated';
import { buildProvider, getRegistry } from './registry';
import { loadSecrets, loadState, setEntryStatus } from './store';

export type TestResult =
  | { ok: true; message: string }
  | { ok: false; code: string; message: string };

/**
 * Checks a saved provider entry. Language providers get a real one-token request; other kinds
 * (image, speech, transcription) can't be probed without spending credit, so they are only built.
 */
export async function testEntry(id: string, modelId?: string): Promise<TestResult> {
  const [state, secrets] = await Promise.all([loadState(), loadSecrets()]);
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return { ok: false, code: 'invalid-payload', message: 'Unknown provider entry' };
  const cat = CATALOG.find((c) => c.id === entry.provider);
  if (!cat) return { ok: false, code: 'invalid-payload', message: 'Unknown provider' };

  try {
    buildProvider(entry, secrets[id] ?? {}, cat);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await setEntryStatus(id, 'error', message);
    return { ok: false, code: 'invalid-payload', message };
  }

  if (!cat.kinds.includes('language')) {
    await setEntryStatus(id, 'ready');
    return { ok: true, message: 'Saved. This provider has no chat models, so it was not probed.' };
  }

  const model = modelId || Object.values(state.slots).find((c) => c?.entryId === id)?.modelId || cat.knownModels.language?.[0];
  if (!model) return { ok: false, code: 'invalid-payload', message: 'Enter a model id to test with' };

  try {
    const registry = await getRegistry();
    await generateText({
      model: registry.languageModel(`${id}:${model}` as never) as LanguageModel,
      prompt: 'Ping',
      maxOutputTokens: 5,
      maxRetries: 0,
    });
    await setEntryStatus(id, 'ready');
    return { ok: true, message: 'Connection works' };
  } catch (err) {
    const gw = toGatewayError(err);
    const message = gw.ok === false ? gw.message : 'Request failed';
    // A 400 means the endpoint and key were accepted; the test prompt or model options were not.
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 400) {
      await setEntryStatus(id, 'ready');
      return { ok: true, message: 'Reached the provider (it rejected the test request, but the key was accepted)' };
    }
    await setEntryStatus(id, 'error', message);
    return { ok: false, code: gw.ok === false ? gw.code : 'network', message };
  }
}
