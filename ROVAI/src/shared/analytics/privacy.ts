const SENSITIVE_KEYS = new Set([
  'apikey',
  'api_key',
  'key',
  'password',
  'passwd',
  'secret',
  'token',
  'auth',
  'authorization',
  'bearer',
  'prompt',
  'pagecontent',
  'content',
  'html',
]);

export function sanitizeProperties(
  properties: Record<string, unknown> = {},
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(properties)) {
    const lower = key.toLowerCase();

    // Redact sensitive keys
    if (SENSITIVE_KEYS.has(lower) || lower.includes('key') || lower.includes('secret') || lower.includes('password')) {
      sanitized[key] = '[REDACTED]';
      continue;
    }

    // Sanitize string values
    if (typeof value === 'string') {
      // Check for token or auth header pattern
      if (/^bearer\s+/i.test(value) || /^sk-[a-zA-Z0-9_-]{10,}/.test(value)) {
        sanitized[key] = '[REDACTED]';
        continue;
      }

      // If it looks like a URL, remove search params (which may contain tokens)
      if (/^https?:\/\//i.test(value)) {
        try {
          const url = new URL(value);
          sanitized[key] = `${url.origin}${url.pathname}`;
          continue;
        } catch {
          // not a valid URL, fall through
        }
      }

      // Truncate long strings to max 128 chars to avoid prompt or document leakage
      if (value.length > 128) {
        sanitized[key] = `${value.slice(0, 128)}...[TRUNCATED]`;
        continue;
      }

      sanitized[key] = value;
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeProperties(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}
