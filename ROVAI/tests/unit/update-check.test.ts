import { describe, it, expect, vi } from 'vitest';
import { checkForUpdate } from '../../src/shared/update-check';

describe('checkForUpdate', () => {
  it('returns update_available with version', async () => {
    vi.stubGlobal('chrome', {
      runtime: {
        requestUpdateCheck: vi.fn(async () => ({ status: 'update_available', version: '1.2.3' })),
      },
    });
    const res = await checkForUpdate();
    expect(res).toEqual({ status: 'update_available', version: '1.2.3' });
  });

  it('returns error when API is unavailable', async () => {
    vi.stubGlobal('chrome', { runtime: {} });
    const res = await checkForUpdate();
    expect(res.status).toBe('error');
  });

  it('surfaces throttled', async () => {
    vi.stubGlobal('chrome', {
      runtime: { requestUpdateCheck: vi.fn(async () => ({ status: 'throttled' })) },
    });
    expect((await checkForUpdate()).status).toBe('throttled');
  });
});
