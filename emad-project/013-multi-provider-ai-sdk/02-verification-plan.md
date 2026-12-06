# 013 multi-provider-ai-sdk — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest (mocked fetch per provider), Playwright temp profile with dev build, real keys only for AC-05 (owner-provided, never committed)
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R1 | V2 | Coverage test (red: remove one provider from catalog → fails): catalog ids ∪ Out-list ⊇ npm `@ai-sdk/*` model providers + docs community snapshot; every `browserOk` provider bundles into the built SW | vitest + build | verification/01-ac01-coverage/run.log |
| AC-02 | R3 | V4 | Contract test per catalog provider (factory + documented settings; mocked fetch asserts documented host + auth header) + emad-interrogate attack brief: settings mis-mapping, key sent to wrong host | vitest + emad-interrogate | verification/02-ac02-fidelity/run.log; verification/02-ac02-fidelity/interrogate.md |
| AC-03 | R2 | V3 | Slot tests (kinds filter; `generate_image` absent without image slot) + live dev app: Image slot lists only image-capable providers | vitest + emad-live-testing | verification/03-ac03-capability/run.log; verification/03-ac03-capability/screenshot.png |
| AC-04 | R4 | V5 | Adapter property check (seeded generator, 1000 runs) over generated Anthropic-shaped histories: text, images, tool_use/tool_result incl. is_error, thinking → round-trip preserves ids/pairing/order; broken variant (drop tool_result id mapping) must fail. Plus existing suites unchanged incl. `agent-loop-formal`; V4 interrogate + baseline-vs-head regression lane | vitest + emad-formal-verification + emad-verify-agent-loop + emad-interrogate | verification/04-ac04-parity/run.log; verification/04-ac04-parity/broken-variant.log; verification/04-ac04-parity/interrogate.md |
| AC-05 | R2 | V3 | Live dev app: switch Chat slot MiniMax → second provider, page question + agent task; network log host check; reload and read slot back | emad-live-testing (`evidence.py screenshot --cdp`) | verification/05-ac05-switch/screenshot.png; verification/05-ac05-switch/run.log |
| AC-06 | R4 | V5 | Property check over generated old-storage states: migrate ×1 == migrate ×N, mapping correct; broken variant (non-idempotent migrate) must fail. Live: seeded profile snapshot before/after, chat works; interrogate data-loss brief | vitest + emad-formal-verification + evidence.py snapshot + emad-interrogate | verification/06-ac06-migration/run.log; verification/06-ac06-migration/broken-variant.log; verification/06-ac06-migration/before-storage.txt; verification/06-ac06-migration/after-storage.txt; verification/06-ac06-migration/screenshot.png |
| AC-07 | R3 | V4 | Unit tests of the OpenRouter PKCE flow (S256 challenge matches verifier, documented request, key stored as secret, cancel/foreign-redirect/exchange failure store nothing) + adversarial review of oauth.ts and the sign-in message | vitest + emad-interrogate | verification/07-ac07-oauth/run.log; verification/07-ac07-oauth/interrogate.md |
| AC-08 | R3 | V4 | `tools/security_gate.py` + scan logs/storage export/request hosts for seeded fake secrets + interrogate exfiltration brief | security_gate + emad-interrogate | verification/08-ac08-secrets/run.log; verification/08-ac08-secrets/interrogate.md |

## Verification Infrastructure Lifecycle
- Update `.agents/skills/emad-verify-rovai/SKILL.md`: add catalog regen check (`node scripts/gen-provider-catalog.mjs --check`) and bundle-size report.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
