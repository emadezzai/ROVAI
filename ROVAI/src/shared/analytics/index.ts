import { analyticsTracker } from './tracker';
import { counterManager } from './counters';
import { timingTracker } from './timing';
import { errorReporter } from './errors';
import { EVENTS } from './events';

export * from './events';
export * from './privacy';
export * from './tracker';
export * from './counters';
export * from './timing';
export * from './errors';
export * from './consent';

export const analytics = analyticsTracker;
export const counters = counterManager;
export const timing = timingTracker;

// Auto-wire timing measurements into analytics
timingTracker['onMeasure'] = (name, duration, props) => {
  analyticsTracker.track('timing', { name, duration, ...props }).catch(() => {});
};

export { errorReporter, EVENTS };
