// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import historical from '@/contributions/historical.json';
import { loadSnapshot } from '@/contributions/load';
import {
  apiVersion,
  author,
  orderRepositories,
  snapshotSchema,
} from '@/contributions/model';

const offline = snapshotSchema.parse(historical);
const production = {
  version: 1,
  source: 'github',
  observedAt: '2026-12-07T14:00:00Z',
  apiVersion,
  author,
  repositories: offline.repositories,
  validation: { searchMatches: 38, examinedCandidates: 38, verifiedPulls: 37 },
};

it('requires fully reconciled production data and refuses historical fallback', async () => {
  expect(
    (
      await loadSnapshot(
        true,
        () => Promise.resolve(JSON.stringify(production)),
        Date.parse(production.observedAt),
      )
    ).source,
  ).toBe('github');
  await expect(
    loadSnapshot(true, () => Promise.resolve(JSON.stringify(historical))),
  ).rejects.toThrow('Production requires');
  await expect(
    loadSnapshot(true, () => Promise.reject(new Error('snapshot unavailable'))),
  ).rejects.toThrow('snapshot unavailable');
  const cases = [
    { searchMatches: 38, examinedCandidates: 37, verifiedPulls: 37 },
    { searchMatches: 38, examinedCandidates: 38, verifiedPulls: 42 },
    { searchMatches: 38, examinedCandidates: 38, verifiedPulls: 36 },
  ];
  for (const validation of cases) {
    expect(snapshotSchema.safeParse({ ...production, validation }).success).toBe(false);
  }
});

it('allows a merge at the refresh instant and refuses later records', () => {
  const first = offline.repositories[0];
  const pull = first?.pulls[0];
  if (!first || !pull) throw new Error('Missing V14 data.');
  const ready = {
    ...production,
    validation: { searchMatches: 1, examinedCandidates: 1, verifiedPulls: 1 },
  };
  expect(
    snapshotSchema.safeParse({
      ...ready,
      repositories: [{ ...first, pulls: [{ ...pull, mergedAt: ready.observedAt }] }],
    }).success,
  ).toBe(true);
  expect(
    snapshotSchema.safeParse({
      ...ready,
      repositories: [
        { ...first, pulls: [{ ...pull, mergedAt: '2026-12-08T00:00:00Z' }] },
      ],
    }).success,
  ).toBe(false);
});

it('breaks ties by byte order for stable identities', () => {
  const first = offline.repositories[0];
  const pull = first?.pulls[0];
  if (!first || !pull) throw new Error('Missing V14 data.');
  const ordered = orderRepositories([
    {
      ...first,
      id: 'Z',
      pulls: [
        { ...pull, id: 'z' },
        { ...pull, id: 'a' },
      ],
    },
    { ...first, id: 'A' },
  ]);
  expect(ordered.map((repo) => repo.id)).toEqual(['A', 'Z']);
  expect(ordered[1]?.pulls.map((item) => item.id)).toEqual(['a', 'z']);
});

it('rejects stale and future-dated live contribution snapshots', async () => {
  const read = () => Promise.resolve(JSON.stringify(production));
  await expect(
    loadSnapshot(true, read, Date.parse('2026-12-09T12:00:00Z')),
  ).rejects.toThrow(/stale or future-dated/);
  await expect(
    loadSnapshot(true, read, Date.parse('2026-12-07T12:00:00Z')),
  ).rejects.toThrow(/stale or future-dated/);
});
