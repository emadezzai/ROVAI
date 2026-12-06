---
name: lesson-provider-slots-replace-single-key-config-legacy-key-migrates
type: lesson
scope: project
description: Provider slots replace single-key config; legacy key migrates on boot and on late writes
fingerprint: -
hits: 1
status: active
paths: 
created: 2026-11-24
updated: 2026-11-24
---

App no longer reads a single key/model: providers.v1 (+ .secrets) and slots drive stream()/complete() via shared/llm/model-resolver. Old llm.apiKey profiles migrate in background/llm/providers/migrate.ts (boot + onLegacyKeyWritten). Tests that mock getLLMConfig need configured:true, not apiKey. Sidecar status listens to providers.* storage changes.
