# Security Gate Report

Status: FAIL · scope: working tree · files: 1001
Findings: 0 critical · 1 high · 6 medium · 1 low

| Severity | Rule | Location | Problem | Fix |
|---|---|---|---|---|
| high | generic-secret | `ROVAI/src/shared/llm/storage.ts:7` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | nginx-header-x-content-type-options | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | Missing X-Content-Type-Options header | add_header X-Content-Type-Options ... always; |
| medium | nginx-header-content-security-policy | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | Missing Content-Security-Policy header | add_header Content-Security-Policy ... always; |
| medium | nginx-clickjacking | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | No click-jacking protection (X-Frame-Options / frame-ancestors) | add_header X-Frame-Options DENY always; |
| medium | generic-secret | `ROVAI/tests/integration/analytics-privacy.test.ts:44` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/storage-encryption.test.ts:11` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| medium | generic-secret | `ROVAI/tests/unit/tts.test.ts:23` | Hard-coded secret value | Move the value to an environment variable / secret manager and rotate it. |
| low | nginx-server-tokens | `.agents/skills/emad-book-to-site/templates/docker/nginx.conf:0` | Nginx version exposed (server_tokens not off) | server_tokens off; |

## External scanners

| Tool | Status | Detail |
|---|---|---|
| gitleaks | FINDINGS | 1:11AM INF 126 commits scanned. | 1:11AM INF scanned ~15964340 bytes (15.96 MB) in 19.5s | 1:11AM WRN leaks found: 58 |
| semgrep | NOT_INSTALLED | install semgrep to enable |
| osv-scanner | NOT_INSTALLED | install osv-scanner to enable |

Not run (coverage gap, not a pass): semgrep, osv-scanner
