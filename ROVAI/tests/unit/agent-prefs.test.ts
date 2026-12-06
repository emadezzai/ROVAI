import { describe, it, expect } from 'vitest';
import { SettingsSchema } from '../../src/shared/storage/schemas';

describe('agent preferences schema', () => {
  it('defaults', () => {
    const s = SettingsSchema.parse({});
    expect(s.agentMaxSteps).toBe(30);
    expect(s.agentTaskTimeoutSec).toBe(600);
    expect(s.agentConfirmDestructive).toBe(true);
    expect(s.agentAutoPauseOnInput).toBe(true);
    expect(s.agentLocalFileAccess).toBe(false);
    expect(s.agentAllowDownloads).toBe(true);
    expect(s.agentAllowTabCreation).toBe(true);
    expect(s.agentAllowTabGrouping).toBe(true);
    expect(s.agentProgressScreenshots).toBe(true);
  });

  it('clamps invalid values at the schema boundary', () => {
    expect(() => SettingsSchema.parse({ agentMaxSteps: 3 })).toThrow();
    expect(() => SettingsSchema.parse({ agentMaxSteps: 500 })).toThrow();
    expect(() => SettingsSchema.parse({ agentTaskTimeoutSec: 10 })).toThrow();
  });
});
