# Security Gate Report

Status: FAIL · scope: working tree · files: 1054
Findings: 0 critical · 0 high · 18 medium · 1 low

| Severity | Rule | Location | Problem | Fix |
|---|---|---|---|---|
| medium | nginx-header-x-content-type-options | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | Missing X-Content-Type-Options header | add_header X-Content-Type-Options ... always; |
| medium | nginx-header-content-security-policy | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | Missing Content-Security-Policy header | add_header Content-Security-Policy ... always; |
| medium | nginx-clickjacking | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | No click-jacking protection (X-Frame-Options / frame-ancestors) | add_header X-Frame-Options DENY always; |
| medium | generic-secret | `ROVAI/tests/integration/analytics-privacy.test.ts:44` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/integration/api-key-store.test.ts:104` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/agent-handler-key.test.ts:9` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/agent-handler-key.test.ts:33` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/api-key.test.ts:90` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/chat-characterization.test.ts:92` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/fake-llm.test.ts:22` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/fake-llm.test.ts:40` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/llm-gateway.test.ts:25` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/llm-gateway.test.ts:86` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/migrate-key.test.ts:53` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/migrate-key.test.ts:112` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/storage-encryption.test.ts:11` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/storage-schemas.test.ts:31` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/tts.test.ts:23` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| low | nginx-server-tokens | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | Nginx version exposed (server_tokens not off) | server_tokens off; |

## External scanners

| Tool | Status | Detail |
|---|---|---|
| gitleaks | FINDINGS | 8:55AM INF 127 commits scanned. | 8:55AM INF scanned ~29034226 bytes (29.03 MB) in 19.1s | 8:55AM WRN leaks found: 58 |
| semgrep | NOT_INSTALLED | install semgrep to enable |
| osv-scanner | NOT_INSTALLED | install osv-scanner to enable |

Not run (coverage gap, not a pass): semgrep, osv-scanner
