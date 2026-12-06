import { describe, it, expect } from 'vitest';

import { readSurface, fullscreenUrl } from '../../src/sidecar/lib/surface';

describe('readSurface', () => {
  it('defaults to the side panel', () => {
    expect(readSurface('')).toEqual({ surface: 'panel', conversationId: undefined });
    expect(readSurface('?foo=1').surface).toBe('panel');
  });

  it('detects the full-tab view and the thread it carries', () => {
    expect(readSurface('?fullscreen=1&conv=conv-9')).toEqual({
      surface: 'tab',
      conversationId: 'conv-9',
    });
    expect(readSurface('?fullscreen=true').surface).toBe('tab');
  });

  it('treats any other value as the panel', () => {
    expect(readSurface('?fullscreen=0').surface).toBe('panel');
  });
});

describe('fullscreenUrl', () => {
  it('carries the conversation id', () => {
    const url = fullscreenUrl('conv-42');
    expect(url).toContain('src/sidecar/index.html?');
    expect(url).toContain('fullscreen=1');
    expect(url).toContain('conv=conv-42');
  });

  it('omits the id when there is no conversation yet', () => {
    expect(fullscreenUrl(null)).not.toContain('conv=');
  });
});
