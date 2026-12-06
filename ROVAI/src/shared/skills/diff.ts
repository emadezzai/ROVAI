import type { Capability } from './capabilities';

export interface DiffLine {
  kind: 'same' | 'add' | 'del';
  text: string;
}

const MAX_DIFF_LINES = 500;

export function lineDiff(before: string, after: string): DiffLine[] {
  const a = String(before || '').split('\n').slice(0, MAX_DIFF_LINES);
  const b = String(after || '').split('\n').slice(0, MAX_DIFF_LINES);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: 'del', text: a[i] });
      i++;
    } else {
      out.push({ kind: 'add', text: b[j] });
      j++;
    }
  }
  while (i < m) out.push({ kind: 'del', text: a[i++] });
  while (j < n) out.push({ kind: 'add', text: b[j++] });
  return out;
}

export function capabilityDelta(
  reviewedIds: string[],
  nextCaps: Capability[],
): Capability[] {
  const known = new Set(reviewedIds);
  return nextCaps.filter((c) => !known.has(c.id));
}
