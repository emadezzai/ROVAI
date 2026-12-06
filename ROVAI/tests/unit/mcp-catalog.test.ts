import { describe, it, expect } from 'vitest';
import { MCP_CATALOG } from '../../src/shared/mcp/catalog';

describe('MCP marketplace catalog', () => {
  it('has unique ids', () => {
    const ids = MCP_CATALOG.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every entry has a name, description, and https (or localhost http) URL', () => {
    for (const e of MCP_CATALOG) {
      expect(e.name.length, e.id).toBeGreaterThan(1);
      expect(e.description.length, e.id).toBeGreaterThan(10);
      expect(e.url, e.id).toMatch(/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//);
    }
  });

  it('only lists auth types ROVAI can actually satisfy (none / header)', () => {
    for (const e of MCP_CATALOG) {
      expect(['none', 'header', undefined], e.id).toContain(e.auth);
      if (e.auth === 'header') expect(e.authHint, e.id).toBeTruthy();
    }
  });

  it('transport is http, sse, or unset', () => {
    for (const e of MCP_CATALOG) {
      expect(['http', 'sse', undefined]).toContain(e.transport);
    }
  });

  it('keeps the working staples', () => {
    const ids = new Set(MCP_CATALOG.map((e) => e.id));
    for (const expected of ['github', 'stripe', 'deepwiki', 'filesystem-local']) {
      expect(ids.has(expected), expected).toBe(true);
    }
  });
});
