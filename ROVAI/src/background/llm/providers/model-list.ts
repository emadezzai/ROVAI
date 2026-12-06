import { CATALOG } from '../../../shared/providers/catalog.generated';
import { toModelInfos, type ModelInfo } from '../../../shared/providers/models';

type Style = 'openai' | 'anthropic' | 'google' | 'ollama' | 'cohere';
interface Source {
  style: Style;
  /** Documented API root; a user-set `baseURL` setting replaces it. */
  base?: string;
}

// Model-listing endpoints each provider documents. Providers without one fall back to the model ids in the
// package typings, and the user can always type any id.
const SOURCES: Record<string, Source> = {
  openai: { style: 'openai', base: 'https://api.openai.com/v1' },
  'openai-compatible': { style: 'openai' },
  openrouter: { style: 'openai', base: 'https://openrouter.ai/api/v1' },
  groq: { style: 'openai', base: 'https://api.groq.com/openai/v1' },
  deepseek: { style: 'openai', base: 'https://api.deepseek.com' },
  mistral: { style: 'openai', base: 'https://api.mistral.ai/v1' },
  xai: { style: 'openai', base: 'https://api.x.ai/v1' },
  togetherai: { style: 'openai', base: 'https://api.together.xyz/v1' },
  fireworks: { style: 'openai', base: 'https://api.fireworks.ai/inference/v1' },
  deepinfra: { style: 'openai', base: 'https://api.deepinfra.com/v1/openai' },
  cerebras: { style: 'openai', base: 'https://api.cerebras.ai/v1' },
  moonshotai: { style: 'openai', base: 'https://api.moonshot.ai/v1' },
  zai: { style: 'openai', base: 'https://api.z.ai/api/paas/v4' },
  zhipu: { style: 'openai', base: 'https://open.bigmodel.cn/api/paas/v4' },
  huggingface: { style: 'openai', base: 'https://router.huggingface.co/v1' },
  alibaba: { style: 'openai', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1' },
  gateway: { style: 'openai', base: 'https://ai-gateway.vercel.sh/v1' },
  aihubmix: { style: 'openai', base: 'https://aihubmix.com/v1' },
  friendliai: { style: 'openai', base: 'https://api.friendli.ai/serverless/v1' },
  ollm: { style: 'openai', base: 'https://api.ollm.com/v1' },
  zerogpu: { style: 'openai', base: 'https://api.zerogpu.ai/v1' },
  interfaze: { style: 'openai', base: 'https://api.interfaze.ai/v1' },
  'neon-ai-gateway': { style: 'openai' },
  anthropic: { style: 'anthropic', base: 'https://api.anthropic.com/v1' },
  google: { style: 'google', base: 'https://generativelanguage.googleapis.com/v1beta' },
  ollama: { style: 'ollama', base: 'http://localhost:11434' },
  cohere: { style: 'cohere', base: 'https://api.cohere.com/v1' },
};

export type ListResult =
  | { ok: true; models: ModelInfo[]; source: 'api' | 'catalog' }
  | { ok: false; message: string };

function fromCatalog(providerId: string): ModelInfo[] {
  const cat = CATALOG.find((c) => c.id === providerId);
  if (!cat) return [];
  return Object.entries(cat.knownModels).flatMap(([kind, ids]) => (ids ?? []).map((id) => ({ id, kind: kind as ModelInfo['kind'] })));
}

function trimBase(u: string): string {
  return u.replace(/\/+$/, '');
}

export async function listModels(
  providerId: string,
  settings: Record<string, unknown>,
  secrets: Record<string, string>,
  signal?: AbortSignal,
): Promise<ListResult> {
  const src = SOURCES[providerId];
  const custom = typeof settings.baseURL === 'string' && settings.baseURL ? trimBase(settings.baseURL) : undefined;
  const base = custom ?? src?.base;
  const fallback = () => ({ ok: true as const, models: fromCatalog(providerId), source: 'catalog' as const });
  if (!src || !base) return fallback();

  const key = secrets.apiKey ?? secrets.authToken ?? '';
  let url = '';
  const headers: Record<string, string> = {};
  switch (src.style) {
    case 'openai':
      url = `${base}/models`;
      if (key) headers.Authorization = `Bearer ${key}`;
      break;
    case 'anthropic':
      url = `${base}/models?limit=1000`;
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
      break;
    case 'google':
      url = `${base}/models?pageSize=1000`;
      headers['x-goog-api-key'] = key;
      break;
    case 'ollama':
      url = `${base.replace(/\/api$/, '')}/api/tags`;
      break;
    case 'cohere':
      url = `${base}/models?page_size=1000`;
      headers.Authorization = `Bearer ${key}`;
      break;
  }

  try {
    const res = await fetch(url, { headers, signal });
    if (res.status === 401 || res.status === 403) return { ok: false, message: 'Key rejected' };
    if (!res.ok) return fallback();
    const json = (await res.json()) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    let ids: string[] = [];
    if (src.style === 'google') {
      ids = (json.models ?? [])
        .filter((m: any) => !m.supportedGenerationMethods || m.supportedGenerationMethods.some((x: string) => /generate|predict|embed/i.test(x))) // eslint-disable-line @typescript-eslint/no-explicit-any
        .map((m: any) => String(m.name).replace(/^models\//, '')); // eslint-disable-line @typescript-eslint/no-explicit-any
    } else if (src.style === 'ollama') {
      ids = (json.models ?? []).map((m: any) => String(m.name)); // eslint-disable-line @typescript-eslint/no-explicit-any
    } else if (src.style === 'cohere') {
      ids = (json.models ?? []).map((m: any) => String(m.name)); // eslint-disable-line @typescript-eslint/no-explicit-any
    } else {
      const list = Array.isArray(json) ? json : (json.data ?? json.models ?? []);
      ids = list.map((m: any) => String(m.id ?? m.name)); // eslint-disable-line @typescript-eslint/no-explicit-any
    }
    ids = ids.filter((id) => id && id !== 'undefined');
    if (ids.length === 0) return fallback();
    return { ok: true, models: toModelInfos(ids), source: 'api' };
  } catch {
    return fallback();
  }
}
