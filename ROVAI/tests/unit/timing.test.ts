import { describe, it, expect, vi } from 'vitest';
import { TimingTracker } from '../../src/shared/analytics/timing';

describe('19.T4 — File test: TimingTracker', () => {
  it('should mark and measure duration in milliseconds', async () => {
    const onMeasure = vi.fn();
    const timing = new TimingTracker(onMeasure);

    timing.mark('start-query');
    await new Promise((r) => setTimeout(r, 20));

    const duration = timing.measure('query-duration', 'start-query', { model: 'MiniMax-M3' });

    expect(duration).toBeGreaterThanOrEqual(15);
    expect(onMeasure).toHaveBeenCalledWith('query-duration', expect.any(Number), { model: 'MiniMax-M3' });
  });

  it('should return 0 when start mark does not exist', () => {
    const timing = new TimingTracker();
    const duration = timing.measure('non-existent', 'missing-mark');
    expect(duration).toBe(0);
  });
});
