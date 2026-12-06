import { describe, it, expect } from 'vitest';
import {
  keywordsOf,
  sharedKeywords,
  findCluster,
  hostnameOf,
  type TabSignal,
} from '../../src/background/tab-radar';

const sig = (title: string, url: string): TabSignal => ({
  url,
  title,
  hostname: hostnameOf(url),
  keywords: keywordsOf(title),
});

describe('tab radar', () => {
  it('extracts meaningful keywords, dropping stopwords', () => {
    const k = keywordsOf('How to Learn Python Programming - YouTube');
    expect(k.has('python')).toBe(true);
    expect(k.has('programming')).toBe(true);
    expect(k.has('learn')).toBe(false); // stopword
  });

  it('same non-generic hostname counts as topic signal', () => {
    const a = sig('Intro to Programming', 'https://linkedin.com/learning/a');
    const b = sig('Advanced Course', 'https://linkedin.com/learning/b');
    expect(sharedKeywords(a, b).has('site:linkedin.com')).toBe(true);
  });

  it('generic hosts do not cluster on hostname alone', () => {
    const a = sig('cat video', 'https://youtube.com/watch?a');
    const b = sig('dog video', 'https://youtube.com/watch?b');
    expect([...sharedKeywords(a, b)]).toEqual([]);
  });

  it('finds a cluster when 3+ tabs share keywords', () => {
    const map = new Map<number, TabSignal>([
      [1, sig('Python programming tutorial', 'https://a.dev/1')],
      [2, sig('Learn Python programming basics', 'https://b.dev/2')],
      [3, sig('Python programming projects', 'https://c.dev/3')],
      [4, sig('Cooking recipes for dinner', 'https://d.dev/4')],
    ]);
    const cluster = findCluster(map);
    expect(cluster).not.toBeNull();
    expect(cluster!.tabs).toHaveLength(3);
    expect(cluster!.topic).toContain('python');
  });

  it('no cluster with only 2 related tabs', () => {
    const map = new Map<number, TabSignal>([
      [1, sig('Python programming tutorial', 'https://a.dev/1')],
      [2, sig('Python programming projects', 'https://b.dev/2')],
    ]);
    expect(findCluster(map)).toBeNull();
  });
});
