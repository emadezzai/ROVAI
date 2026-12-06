---
name: gotcha-ai-sdk-provider-capability-construct-a-model-of-each-kind-no
type: gotcha
scope: project
description: AI SDK provider capability = construct a model of each kind, not method presence
fingerprint: -
hits: 1
status: active
paths: 
created: 2026-11-24
updated: 2026-11-24
---

Every @ai-sdk/* provider object exposes languageModel/imageModel/speechModel/... methods; unsupported kinds throw NoSuchModelError when called. Detect capabilities by calling provider.<kind>Model('probe') in try/catch (scripts/gen-provider-catalog.mjs). Some providers use other constructors (Workers AI: chat) — see 'methods' in providers.allowlist.json.
