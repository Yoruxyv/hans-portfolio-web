import { describe, expect, it } from 'vitest';
import historical from '@/contributions/historical.json';
import {
  categories,
  formatDate,
  orderRepositories,
  repositoryUrl,
  snapshotSchema,
  summarize,
} from '@/contributions/model';
import { loadSnapshot } from '@/contributions/load';
import { classify } from '../../scripts/github/classify';
import { eligible } from '../../scripts/github/synchronize';
import { summarizeMeasurements } from '@/evidence/measurements';

describe('eligibility', () => {
  const baseline = {
    author: 'Yoruxyv',
    merged: true,
    mergedAt: '2026-01-01T01:00:00Z',
    owner: 'Community',
    private: false,
    visibility: 'public',
    stars: 101,
  };
  it.each([
    [99, false],
    [100, false],
    [101, true],
    [230, true],
  ])('evaluates %s destination stars', (stars, expected) => {
    expect(eligible({ ...baseline, stars })).toBe(expected);
  });
  it.each([
    { owner: 'yORuxyV' },
    { owner: 'PanganKITA-Labs' },
    { author: 'someone-else' },
    { author: undefined },
    { private: true },
    { visibility: 'internal' },
    { merged: false },
    { mergedAt: null },
  ])('excludes %j', (changes) => {
    expect(eligible({ ...baseline, ...changes })).toBe(false);
  });
  it('matches the author case-insensitively', () => {
    expect(eligible({ ...baseline, author: 'yORUxyv' })).toBe(true);
  });
});

describe('snapshot contract', () => {
  const sample = snapshotSchema.parse(historical);
  it('reconciles V14 and preserves the uncategorized pull in All work', () => {
    expect(summarize(sample.repositories)).toEqual({
      total: 37,
      repositoryCount: 28,
      counts: { all: 37, code: 6, documentation: 13, localization: 31 },
    });
    expect(
      sample.repositories
        .flatMap((repo) => repo.pulls)
        .filter((pull) => pull.categories.length === 0),
    ).toHaveLength(1);
    expect(categories).toHaveLength(3);
  });
  it('provides deterministic tie ordering independent of inputs', () => {
    const first = sample.repositories[0];
    const second = sample.repositories[1];
    const a = second?.pulls[0];
    const b = second?.pulls[1];
    if (!first || !second || !a || !b)
      throw new Error('Expected baseline archive items');
    const sorted = orderRepositories([
      { ...first, id: 'z', stars: 200 },
      {
        ...second,
        id: 'a',
        stars: 200,
        pulls: [
          { ...b, mergedAt: a.mergedAt },
          { ...a, number: b.number + 1 },
        ],
      },
    ]);
    expect(sorted.map((repo) => repo.id)).toEqual(['a', 'z']);
    expect(sorted[0]?.pulls.map((pull) => pull.number)).toEqual([
      b.number + 1,
      b.number,
    ]);
    expect(repositoryUrl(first)).toBe(
      'https://github.com/nextlevelbuilder/ui-ux-pro-max-skill',
    );
    expect(formatDate('2026-12-07', 'long')).toBe('7 December 2026');
  });
  it('prints V14 short date labels in UTC', () => {
    expect(formatDate('2026-09-02T01:00:00+02:00')).toBe('1 Sep 2026');
  });
  it('rejects duplicated repositories, pull identities, categories, alien URLs and malformed metadata', () => {
    const repo = sample.repositories[0];
    const pull = repo?.pulls[0];
    if (!repo || !pull) throw new Error('Missing baseline archive items');
    for (const bad of [
      [repo, repo],
      [repo, { ...repo, id: 'another', name: 'renamed' }],
      [{ ...repo, owner: 'YoRuxyv' }],
      [{ ...repo, stars: 100 }],
      [{ ...repo, name: '../escape' }],
      [{ ...repo, pulls: [pull, { ...pull, id: 'another' }] }],
      [{ ...repo, pulls: [{ ...pull, mergedAt: '2027-01-01T00:00:00Z' }] }],
      [{ ...repo, pulls: [{ ...pull, categories: ['code', 'code'] }] }],
    ])
      expect(snapshotSchema.safeParse({ ...sample, repositories: bad }).success).toBe(
        false,
      );
  });
  it('loads the validated historical fixture offline', async () => {
    expect((await loadSnapshot(false)).source).toBe('v14');
  });
});

it('classifies overlapping documentation and localization, executable changes, and unknown files', () => {
  expect(
    classify('untouched', [
      'README.id.md',
      'docs/guide.md',
      'src/main.ts',
      'src/i18n/id.json',
    ]),
  ).toEqual(['code', 'documentation', 'localization']);
  expect(classify('unknown', ['.gitattributes', 'LICENSE', 'data.json'])).toEqual([]);
  expect(classify('single', ['web/locales/id.ts'])).toEqual(['localization']);
});

it('uses reviewed pull identities when file extensions and paths misstate the work', () => {
  expect(
    classify('PR_kwDOKsiuYs8AAAABEBwTyg', ['Language.xml', 'Languages.cs']),
  ).toEqual(['localization']);
  expect(
    classify('PR_kwDOBTBSOM8AAAABD9Xzmw', ['README-id.md', 'Language.xml']),
  ).toEqual(['documentation', 'localization']);
  expect(classify('PR_kwDOR50T8s8AAAABI-0jdg', ['README.md', 'jobstreet.ts'])).toEqual([
    'code',
  ]);
  expect(
    classify('PR_kwDOHy0Bzc8AAAABU0T9Qw', [
      'crates/ruff_linter/resources/mdtest/flake8-bugbear/duplicate-handler-exception.md',
      'crates/ruff_linter/src/rules/flake8_bugbear/rules/duplicate_exceptions.rs',
    ]),
  ).toEqual(['code']);
});

it('computes sample standard deviation and refuses invalid observations', () => {
  expect(summarizeMeasurements([1, 2, 3])).toEqual({ mean: 2, deviation: 1 });
  for (const input of [[], [1], [0, 3], [2, Infinity]])
    expect(() => summarizeMeasurements(input)).toThrow('positive finite');
});
