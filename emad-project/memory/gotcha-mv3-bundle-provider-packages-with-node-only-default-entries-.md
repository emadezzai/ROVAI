---
name: gotcha-mv3-bundle-provider-packages-with-node-only-default-entries-
type: gotcha
scope: project
description: MV3 bundle: provider packages with Node-only default entries break the build
fingerprint: -
hits: 1
status: active
paths: 
created: 2026-11-24
updated: 2026-11-24
---

@ai-sdk/google-vertex default entry pulls google-auth-library (fs/crypto/stream) and fails the service-worker build; use its /edge entry (allowlist 'entries'). Check with npm run build after adding any provider. Community providers can bundle ~1 MB each (neon, aihubmix).
