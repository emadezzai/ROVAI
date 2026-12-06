export class TimingTracker {
  private marks = new Map<string, number>();
  private onMeasure?: (name: string, duration: number, properties: Record<string, unknown>) => void;

  constructor(onMeasure?: (name: string, duration: number, properties: Record<string, unknown>) => void) {
    this.onMeasure = onMeasure;
  }

  mark(name: string): void {
    const time = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.marks.set(name, time);
  }

  measure(
    name: string,
    startMark: string,
    properties: Record<string, unknown> = {},
  ): number {
    const start = this.marks.get(startMark);
    if (start === undefined) return 0;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const duration = Math.max(0, now - start);

    if (this.onMeasure) {
      this.onMeasure(name, duration, properties);
    }

    return duration;
  }

  clear(): void {
    this.marks.clear();
  }
}

export const timingTracker = new TimingTracker();
