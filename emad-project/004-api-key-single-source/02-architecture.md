# 004 api-key-single-source — Architecture & Contracts

Status: CONFIRMED · Inherits: `../000-venture-blueprint/05-architecture-spine.md` AD-01, AD-03, AD-04, AD-06, AD-09, AD-10, AD-11

## 1. Current → Target topology
```mermaid
flowchart LR
  subgraph Before
    MT[Model.tsx] --> SY[(sync settings.apiKey PLAINTEXT)]
    MT --> SL[setLLMConfig → session llm.apiKey plain]
    OB[ApiKey.tsx] --> KM[KeyManager → session llm.apiKey cipher]
    G[getLLMConfig 4-way lookup] --> SY & SL & KM
  end
  subgraph After
    UI[Model.tsx / ApiKey.tsx / useSession] -- IPC SETTINGS_API_KEY_* --> H[handlers/settings.ts]
    H --> AK[background/llm/api-key.ts]
    AK --> L[(chrome.storage.local llm.apiKey)]
    CFG[background/llm/config.ts getLLMConfig] --> AK
    CALLERS[chat, inline, voice, news, autophagy, tools, resume, scheduled] --> CFG
  end
```

## 2. Caller usage sketch
```ts
// background callers
const { apiKey, model, baseUrl } = await getLLMConfig();          // background/llm/config.ts
if (!apiKey) return { ok: false, code: 'no-key' };

// UI (options/onboarding/sidecar)
await chrome.runtime.sendMessage({ type: MSG.SETTINGS_API_KEY_SET, payload: { key } });   // → {ok:true}
const r = await chrome.runtime.sendMessage({ type: MSG.SETTINGS_API_KEY_STATUS });       // → {ok:true,data:{configured:true,last4:'a1b2'}}
await chrome.runtime.sendMessage({ type: MSG.SETTINGS_API_KEY_CLEAR });
```

## 3. Candidates
| | C1: keep `KeyManager`, fix storage area | C2: plain module `api-key.ts` (winner) |
|---|---|---|
| Shape | class + fake crypto + multi-provider | 4 functions, one key |
| Red flags | shallow crypto theatre, unused multi-provider (speculative generality), seed in source | none |
| Test seam | needs crypto mocks | `chrome.storage.local` fake |
Winner C2. Principles: honesty over theatre, YAGNI, one source of truth.

## 4. Module contracts
`ROVAI/src/background/llm/api-key.ts` (new):
```ts
export async function getApiKey(): Promise<string | null>;          // memory cache, invalidated by chrome.storage.onChanged('local','llm.apiKey')
export async function setApiKey(key: string): Promise<void>;         // trims; throws Error('invalid-key') if <10 chars or contains whitespace
export async function clearApiKey(): Promise<void>;                  // removes local + legacy session/sync copies
export async function apiKeyStatus(): Promise<{ configured: boolean; last4: string | null }>;
```
`ROVAI/src/background/llm/config.ts` (new, moved from `shared/llm/storage.ts`):
```ts
export async function getLLMConfig(): Promise<LLMConfig>;  // apiKey=getApiKey()??''; model=local llm.model ?? settings.model ?? MODEL; baseUrl=local llm.baseUrl ?? BASE_URL
export async function setModelConfig(p: { model?: string; baseUrl?: string }): Promise<void>; // local only
```
IPC (AD-01, AD-02; category `settings` in `MSG_CATEGORIES`):
| Type | Payload (zod) | Response |
|---|---|---|
| `SETTINGS_API_KEY_SET` | `{ key: z.string().min(10).max(500) }` | `{ok:true}` / `{ok:false,code:'invalid-key'}` |
| `SETTINGS_API_KEY_CLEAR` | none | `{ok:true}` |
| `SETTINGS_API_KEY_STATUS` | none | `{ok:true,data:{configured,last4}}` |
These handlers live in `ROVAI/src/background/handlers/settings.ts`. 007 later restricts them to trusted senders.

## 5. Storage & migration contract (schema v1 → v2)
- Wire `runMigrations()` (`ROVAI/src/shared/storage/migrations.ts:21`, currently never called) into SW boot in `ROVAI/src/background/sw.ts` (top-level, before listeners use config) — expand step.
- Migration `{from:1,to:2}` lives in `ROVAI/src/background/llm/migrate-key.ts` (background-only, because it needs the legacy decrypt); `migrations.ts` gets an injectable list or the SW calls `migrateApiKeyV2()` right after `runMigrations()` and bumps `schemaVersion` to 2 itself. Choose the latter (no shared→background import).
- Order: (1) sync `settings.apiKey` non-empty → candidate; (2) session/local `llm.apiKey` → if it decrypts with legacy seed `'rovai-auth-key-v1'` (inline copy of `deriveKey/decrypt` from `ROVAI/src/shared/storage/encryption.ts`) use plaintext, else if it matches `/^[\x21-\x7e]{10,}$/` and is NOT valid base64-of-IV+cipher, use as-is; (3) write `chrome.storage.local['llm.apiKey']`; (4) remove `settings.apiKey` via `updateSettings` raw write and `chrome.storage.session.remove(['llm.apiKey','llm.model','llm.baseUrl'])` after copying model/baseUrl to local.
- Idempotent: running twice yields same local value; v2 flag prevents rerun.
- Contract step: drop `apiKey` from `SettingsSchema` (`ROVAI/src/shared/storage/schemas.ts:56`) in the same feature (zod `.strip()` default drops unknown keys on parse — confirm `SettingsSchema` is not `.passthrough()`).
- Rollback: older build reading `settings.apiKey` finds none → user re-enters key (acceptable, documented).

## 6. UI contract
- `ROVAI/src/options/sections/Model.tsx:15-30`: replace `apiKeyInput` seeded from `settings.apiKey` with status from `SETTINGS_API_KEY_STATUS`; Save button (not blur) sends SET; Remove sends CLEAR; states per design §4; `data-testid`: `api-key-status`, `api-key-input`, `api-key-save`, `api-key-remove`, `api-key-error`.
- `ROVAI/src/onboarding/steps/ApiKey.tsx:18`: `keyManager.setApiKey` → IPC SET; keep `data-testid="step-api-key"`.
- `ROVAI/src/sidecar/hooks/useSession.ts`: replace 3-store probing with STATUS IPC + re-query on `chrome.storage.onChanged` for `local`/`llm.apiKey`.
- Delete: `ROVAI/src/background/key-manager.ts`, `ROVAI/src/options/options.ts` (dead), `setLLMConfig/clearLLMConfig/getLLMConfig` from `ROVAI/src/shared/llm/storage.ts` (keep only what non-key code still imports; delete file if empty).

## 7. Threat model (STRIDE)
| Threat | Asset / entry | Abuse case | Control | Verified by |
|---|---|---|---|---|
| Info disclosure | key in sync | key replicated to every signed-in device / Google | AD-04, migration removes | AC-02 |
| Info disclosure | IPC STATUS | page script reads key | STATUS returns last4 only; 007 trusted-only | AC-04 |
| Tampering | IPC SET | content script swaps key to attacker proxy key | 007 restricts SET to trusted senders | 007 AC-01 |
| Info disclosure | logs | key in console | AD-11; no log in api-key.ts | AC-05 (grep) |
| Spoofing | ciphertext treated as key | broken auth loop | migration decrypt-or-validate | AC-03 |
| DoS | malformed key | 401 storm | zod min/max + `auth` code surfaced | AC-04 |

## 8. Non-functional budgets
- `getApiKey()` cached: ≤5 ms p95 (unit timing not required; cache hit asserted).
- Migration ≤50 ms, runs once.

## 9. Constitution compliance
- Art. I.1 — key only on device (`chrome.storage.local`), never git/sync.
- Art. I.3 — `DEFAULT_API_KEY` stays `''`.
- Art. III.3 — UI never holds the key after save.
- Art. IV.2 — migration bug fixed test-first (AC-03 table test red on old code).

## 10. YAGNI cuts
No password vault, no multi-provider map, no crypto, no settings UI redesign.
