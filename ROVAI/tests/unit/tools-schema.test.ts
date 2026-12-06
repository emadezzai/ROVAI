import { describe, it, expect } from 'vitest';
import { BROWSER_TOOLS } from '../../src/shared/llm/tools';

describe('6.T2 — File test: BROWSER_TOOLS schema validation', () => {
  it('exports a list of browser tools', () => {
    expect(Array.isArray(BROWSER_TOOLS)).toBe(true);
    expect(BROWSER_TOOLS.length).toBeGreaterThanOrEqual(6);
  });

  it('every tool satisfies the Anthropic Tool specification', () => {
    for (const tool of BROWSER_TOOLS) {
      expect(typeof tool.name).toBe('string');
      expect(tool.name.length).toBeGreaterThan(0);

      expect(typeof tool.description).toBe('string');
      expect(tool.description?.length).toBeGreaterThan(0);

      expect(tool.input_schema).toBeDefined();
      expect(tool.input_schema.type).toBe('object');
      expect(tool.input_schema.properties).toBeDefined();

      if (tool.input_schema.required) {
        expect(Array.isArray(tool.input_schema.required)).toBe(true);
        for (const reqField of tool.input_schema.required) {
          expect((tool.input_schema.properties as Record<string, unknown>)[reqField]).toBeDefined();
        }
      }
    }
  });

  it('contains essential browser action and page extraction tools', () => {
    const names = BROWSER_TOOLS.map((t) => t.name);
    expect(names).toContain('browser_act');
    expect(names).toContain('browser_get_url_content');
    expect(names).toContain('open_page');
    expect(names).toContain('close_browser_tabs');
    expect(names).toContain('group_open_browser_tabs');
    expect(names).toContain('search_browser');
  });
});
