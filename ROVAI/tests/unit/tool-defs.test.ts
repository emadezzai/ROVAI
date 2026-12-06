import { describe, it, expect } from 'vitest';
import { list, TOOLS } from '../../src/background/tools/index';

describe('9.T2 — File test: tool definitions', () => {
  it('registers all 14 required tools', () => {
    expect(TOOLS.size).toBeGreaterThanOrEqual(14);
    const names = list().map((t) => t.name);

    const requiredTools = [
      'browser_act',
      'browser_read',
      'browser_navigate',
      'open_page',
      'close_tabs',
      'group_tabs',
      'search_history',
      'search_bookmarks',
      'search_tabs',
      'take_screenshot',
      'get_url_content',
      'download',
      'manage_cookies',
      'search_browser',
    ];

    for (const toolName of requiredTools) {
      expect(names, `Missing required tool: ${toolName}`).toContain(toolName);
    }
  });

  it('every tool definition satisfies the Tool specification', () => {
    const allTools = list();
    expect(allTools.length).toBeGreaterThanOrEqual(14);

    for (const tool of allTools) {
      expect(typeof tool.name).toBe('string');
      expect(tool.name.length).toBeGreaterThan(0);

      expect(typeof tool.description).toBe('string');
      expect(tool.description.length).toBeGreaterThan(0);

      expect(tool.input_schema).toBeDefined();
      expect(tool.input_schema.type).toBe('object');
      expect(typeof tool.input_schema.properties).toBe('object');
      expect(tool.input_schema.properties).not.toBeNull();

      if (tool.input_schema.required) {
        expect(Array.isArray(tool.input_schema.required)).toBe(true);
      }
    }
  });
});
