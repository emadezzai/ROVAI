# Security Gate Report

Status: PASS · scope: working tree · files: 1199
Findings: 0 critical · 0 high · 43 medium · 1 low

| Severity | Rule | Location | Problem | Fix |
|---|---|---|---|---|
| medium | nginx-header-x-content-type-options | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | Missing X-Content-Type-Options header | add_header X-Content-Type-Options ... always; |
| medium | nginx-header-content-security-policy | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | Missing Content-Security-Policy header | add_header Content-Security-Policy ... always; |
| medium | nginx-clickjacking | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | No click-jacking protection (X-Frame-Options / frame-ancestors) | add_header X-Frame-Options DENY always; |
| medium | generic-secret | `ROVAI/tests/integration/analytics-privacy.test.ts:44` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/api-key-store.test.ts:102` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/ipc-trust.test.ts:50` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/ipc-trust.test.ts:68` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/ipc-trust.test.ts:81` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/providers-switch.test.ts:97` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/providers-switch.test.ts:97` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/providers-switch.test.ts:183` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/providers-switch.test.ts:183` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-agent-picks.test.ts:50` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-bundle.test.ts:48` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-history.test.ts:61` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-import.test.ts:81` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-launch.test.ts:49` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-mcp.test.ts:49` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-output.test.ts:63` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-schedule.test.ts:82` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-site.test.ts:49` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/skills-workflow.test.ts:68` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/agent-handler-key.test.ts:10` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/agent-handler-key.test.ts:34` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/api-key.test.ts:90` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/chat-characterization.test.ts:92` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/fake-llm.test.ts:23` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/fake-llm.test.ts:41` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/llm-gateway.test.ts:24` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/migrate-key.test.ts:53` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/migrate-key.test.ts:120` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/provider-registry.test.ts:99` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/provider-registry.test.ts:100` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/provider-resolver.test.ts:43` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/provider-slots.test.ts:60` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/provider-slots.test.ts:67` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/provider-slots.test.ts:73` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/provider-slots.test.ts:76` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/provider-slots.test.ts:81` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/providers-ui.test.tsx:112` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/storage-encryption.test.ts:11` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/storage-schemas.test.ts:31` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/tts.test.ts:23` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| low | nginx-server-tokens | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | Nginx version exposed (server_tokens not off) | server_tokens off; |

## External scanners

| Tool | Status | Detail |
|---|---|---|
| gitleaks | PASS | 11:55AM INF 40 commits scanned. | 11:55AM INF scanned ~18786621 bytes (18.79 MB) in 1.55s | 11:55AM INF no leaks found |
| semgrep | NOT_INSTALLED | install semgrep to enable |
| osv-scanner | NOT_INSTALLED | install osv-scanner to enable |

Not run (coverage gap, not a pass): semgrep, osv-scanner
