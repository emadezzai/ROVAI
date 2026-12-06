import { describe, it, expect } from 'vitest';
import { ACTIONS, execute } from '../../src/content/actions/index';

describe('actions dispatch table', () => {
  it('registers all 16 required primary actions and aliases', () => {
    const required = [
      'click',
      'doubleClick',
      'tripleClick',
      'rightClick',
      'type',
      'scroll',
      'scrollTo',
      'scrollToElement',
      'scrollBy',
      'fill',
      'select',
      'press',
      'drag',
      'hover',
      'wait',
      'read',
      'screenshot',
    ];

    for (const name of required) {
      expect(ACTIONS[name], `Expected action ${name} to be registered`).toBeTypeOf('function');
    }

    expect(Object.keys(ACTIONS).length).toBeGreaterThanOrEqual(16);
  });

  it('throws on unknown action', async () => {
    await expect(execute('unknown_bogus_action')).rejects.toThrow(/Unknown action: unknown_bogus_action/);
  });

  it('executes registered action through execute()', async () => {
    const result = await execute('wait', { ms: 10 });
    expect(result).toEqual({ ok: true, waited: 10 });
  });
});
