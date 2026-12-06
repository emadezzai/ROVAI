import { describe, it, expect } from 'vitest';
import { actionToStatus } from '../../src/background/agent/types';
import { BROWSER_TOOLS } from '../../src/shared/llm/tools';

describe('10.T2 — Unit test: actionToStatus mapping', () => {
  it('maps primary browser actions to readable status strings', () => {
    expect(actionToStatus('click')).toBe('Clicking');
    expect(actionToStatus('type')).toBe('Typing');
    expect(actionToStatus('fill')).toBe('Filling form');
    expect(actionToStatus('scroll')).toBe('Scrolling');
    expect(actionToStatus('scroll_to')).toBe('Scrolling to an element');
    expect(actionToStatus('drag')).toBe('Dragging');
    expect(actionToStatus('hover')).toBe('Hovering');
    expect(actionToStatus('press')).toBe('Pressing key');
    expect(actionToStatus('wait')).toBe('Waiting');
    expect(actionToStatus('screenshot')).toBe('Taking screenshot');
    expect(actionToStatus('read')).toBe('Reading page');
  });

  it('maps high-level tool names to proper status indicators', () => {
    expect(actionToStatus('open_page')).toBe('Creating tab');
    expect(actionToStatus('close_browser_tabs')).toBe('Closing tabs');
    expect(actionToStatus('close_tabs')).toBe('Closing tabs');
    expect(actionToStatus('group_open_browser_tabs')).toBe('Grouping tabs');
    expect(actionToStatus('group_tabs')).toBe('Grouping tabs');
    expect(actionToStatus('search_history')).toBe('Searching history');
    expect(actionToStatus('search_bookmarks')).toBe('Searching bookmarks');
    expect(actionToStatus('search_tabs')).toBe('Searching tabs');
    expect(actionToStatus('take_screenshot')).toBe('Taking screenshot');
    expect(actionToStatus('browser_get_url_content')).toBe('Reading page');
    expect(actionToStatus('get_url_content')).toBe('Reading page');
    expect(actionToStatus('browser_read')).toBe('Reading page');
  });

  it('extracts nested action from browser_act input payload', () => {
    expect(actionToStatus('browser_act', { action: 'click' })).toBe('Clicking');
    expect(actionToStatus('browser_act', { action: 'type', text: 'hello' })).toBe('Typing');
    expect(actionToStatus('browser_act', { action: 'scroll' })).toBe('Scrolling');
    expect(actionToStatus('browser_act', { action: 'hover' })).toBe('Hovering');
    expect(actionToStatus('browser_act', {})).toBe('Working');
  });

  it('falls back to "Working" for unknown or empty actions', () => {
    expect(actionToStatus('unknown_arbitrary_tool')).toBe('Working');
    expect(actionToStatus('')).toBe('Working');
  });

  it('ensures all declared BROWSER_TOOLS have valid non-empty status values', () => {
    for (const tool of BROWSER_TOOLS) {
      const status = actionToStatus(tool.name);
      expect(status).toBeTruthy();
      expect(typeof status).toBe('string');
      expect(status.length).toBeGreaterThan(0);
    }
  });
});
