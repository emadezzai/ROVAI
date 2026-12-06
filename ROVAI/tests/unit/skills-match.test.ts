import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { compilePattern, matchesUrl, siteSkills, siteRank } from '../../src/shared/skills/match';
import { SkillSchema } from '../../src/shared/skills/schema';
import { saveSkill } from '../../src/shared/skills/registry';
import { idbClear, STORES } from '../../src/shared/storage/idb';

describe('016 T-01 — Chrome match patterns, exclude-wins, siteSkills, and save validation', () => {
  beforeEach(async () => {
    await idbClear(STORES.skills);
  });

  it.each([
    ['https://acme.atlassian.net/browse/*', 'https://acme.atlassian.net/browse/PLAT-1182', true],
    ['https://*.atlassian.net/*', 'https://acme.atlassian.net/browse/PLAT-1182', true],
    ['https://*.atlassian.net/*', 'https://atlassian.net/', true],
    ['*://github.com/*/pull/*', 'http://github.com/org/repo/pull/12', true],
    ['*://github.com/*/pull/*', 'https://github.com/org/repo/issues/12', false],
    ['<all_urls>', 'https://example.com/a', true],
    ['<all_urls>', 'chrome://settings', false],
    ['http://127.0.0.1/*', 'http://127.0.0.1:45123/basic.html', true],
  ])('matches %s against %s -> %s', (pattern, url, expected) => {
    const c = compilePattern(pattern);
    expect(c.ok).toBe(true);
    const res = matchesUrl({ matches: [pattern], excludeMatches: [] }, url);
    expect(res.match).toBe(expected);
  });

  it('gives excludeMatches precedence over matches', () => {
    const res = matchesUrl(
      {
        matches: ['https://github.com/*'],
        excludeMatches: ['https://github.com/settings/*'],
      },
      'https://github.com/settings/tokens',
    );
    expect(res.match).toBe(false);
    expect(res.excludedBy).toBe('https://github.com/settings/*');
  });

  it('rejects invalid patterns with clear messages and blocks saveSkill', async () => {
    expect(compilePattern('acme.atlassian.net/browse')).toMatchObject({ ok: false });
    expect(compilePattern('ftp://example.com/*')).toMatchObject({ ok: false });
    expect(compilePattern('https://foo.*.com/*')).toMatchObject({ ok: false });
    expect(compilePattern('https://example.com')).toMatchObject({ ok: false });

    await expect(
      saveSkill({
        slug: 'bad-pattern',
        name: 'Bad Pattern',
        description: 'Valid long enough description for testing invalid match patterns.',
        instructions: 'Do work.',
        matches: ['not-a-pattern'],
      }),
    ).rejects.toMatchObject({ code: 'skill-invalid', field: 'matches[0]' });
  });

  it('siteSkills separates matching skills and drops siteOnly skills when off-site', () => {
    const jira = SkillSchema.parse({
      id: 's1',
      slug: 'triage',
      name: 'Triage',
      description: 'Triage Jira issues cleanly and summarize priority fields.',
      instructions: 'Triage.',
      matches: ['https://acme.atlassian.net/browse/*'],
      siteOnly: true,
    });
    const global = SkillSchema.parse({
      id: 's2',
      slug: 'sum',
      name: 'Summarize',
      description: 'Summarize any page into bullet points.',
      instructions: 'Summarize.',
    });

    const onJira = siteSkills([jira, global], 'https://acme.atlassian.net/browse/PLAT-1');
    expect(onJira.here.map((s) => s.slug)).toEqual(['triage']);
    expect(onJira.others.map((s) => s.slug)).toEqual(['sum']);
    expect(siteRank(jira, 'https://acme.atlassian.net/browse/PLAT-1')).toBe(1);

    const onOther = siteSkills([jira, global], 'https://example.com/page');
    expect(onOther.here).toEqual([]);
    expect(onOther.others.map((s) => s.slug)).toEqual(['sum']);
    expect(siteRank(jira, 'https://example.com/page')).toBe(0);
  });
});
