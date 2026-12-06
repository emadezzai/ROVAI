import { describe, it, expect } from 'vitest';
import { BROWSER_TOOLS } from '../../src/shared/llm/tools';
import '../../src/background/tools/index';
import { TOOLS } from '../../src/background/tools/registry';

describe('LLM tool surface ↔ registry parity', () => {
  it('every BROWSER_TOOLS entry resolves to a registered handler', () => {
    const missing = BROWSER_TOOLS.filter((t) => !TOOLS.has(t.name)).map((t) => t.name);
    expect(missing, `schemas with no handler: ${missing.join(', ')}`).toEqual([]);
  });

  it('has no duplicate tool names', () => {
    const names = BROWSER_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('every entry has a non-empty description and object input_schema', () => {
    for (const t of BROWSER_TOOLS) {
      expect((t.description ?? '').length, t.name).toBeGreaterThan(10);
      expect(t.input_schema.type, t.name).toBe('object');
    }
  });

  it('exposes the tools ported from the ROVAI RE surface', () => {
    const names = new Set(BROWSER_TOOLS.map((t) => t.name));
    for (const expected of [
      'browser_act',
      'browser_read',
      'browser_navigate',
      'browser_get_url_content',
      'open_page',
      'close_browser_tabs',
      'group_open_browser_tabs',
      'ungroup_open_browser_tabs',
      'search_browser',
      'search_web',
      'search_history',
      'search_bookmarks',
      'list_bookmarks',
      'search_tabs',
      'manage_tab',
      'list_tab_groups',
      'take_screenshot',
      'get_page_html',
      'get_selection',
      'find_elements',
      'create_file',
      'download',
      'manage_cookies',
      'clear_browsing_data',
      'manage_permissions',
      'voice_browser_control',
      'generate_image',
    ]) {
      expect(names.has(expected), `missing tool: ${expected}`).toBe(true);
    }
  });
});
