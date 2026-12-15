// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it, vi } from 'vitest';
import { loadActivity } from '@/activity/load';
import type { ActivitySnapshot } from '@/activity/model';
import { formatActivityTitle, formatSyncTime } from '@/activity/presentation';
import { githubAccount } from '@/profile/identity';
import type { ProfileSnapshot } from '@/profile/snapshot';
import { projectSelections } from '@/projects/definition';
import { createClient } from '../../../scripts/github/client';
import { observeActivity } from '../../../scripts/github/activity/observe';

it('presents a recognized scope and breaking marker with the exact PR title text', () => {
  expect(formatActivityTitle('feat(api/client)!: use the public HTTP API')).toEqual({
    type: 'Feature',
    title: 'use the public HTTP API',
    scope: 'api/client',
    breaking: true,
  });
  expect(
    formatActivityTitle('docs: guide operators through a first stream'),
  ).toMatchObject({
    type: 'Documentation',
    title: 'guide operators through a first stream',
  });
});

it.each([
  'buildkite: Update the pipeline',
  'Fix: Handle an empty response',
  'fix:  Preserve spacing',
  'Update CLI usage (fix: --help)',
  'feat!: ',
])('preserves the whole title for %s', (title) => {
  expect(formatActivityTitle(title)).toEqual({ type: 'Merged PR', title });
});

it('displays the synchronization instant in UTC to the minute', () => {
  expect(formatSyncTime('2026-12-09T02:05:59.000Z')).toBe('9 Dec 2026, 02:05 UTC');
});

const now = Date.parse('2026-12-08T08:00:00Z');
function repositoryFixture(key: string) {
  const repo = projectSelections.approved.find(({ id }) => id === key)?.repository;
  if (!repo)
    throw new Error('The activity test needs its approved repository fixture.');
  return repo;
}
const tachyron = repositoryFixture('tachyron');
const semantix = repositoryFixture('semantix');
const profile: ProfileSnapshot = {
  version: 1,
  observedAt: new Date(now).toISOString(),
  profile: githubAccount,
  avatar: { webp: 'unused', sha256: 'a'.repeat(64), width: 460, height: 460 },
  repositories: [tachyron, semantix].map((repo) => ({
    ...repo,
    defaultBranch: 'main',
  })),
};

function mergeEvent(
  number: number,
  id: number = tachyron.id,
  hour = 6,
  actorId: number = githubAccount.id,
) {
  return {
    type: 'PullRequestEvent',
    public: true,
    actor: { id: actorId },
    repo: { id },
    created_at: new Date(Date.UTC(2026, 11, 8, hour)).toISOString(),
    payload: { action: 'merged', number },
  };
}

function mergeDetails(number: number, id: number = tachyron.id, minute = 0) {
  return {
    number,
    title: 'Implement public feature',
    merged_at: new Date(Date.UTC(2026, 11, 8, 6, minute)).toISOString(),
    user: { id: githubAccount.id, type: 'User' },
    base: { ref: 'main', repo: { id } },
    labels: [],
  };
}

function mockGitHub(
  events: ReturnType<typeof mergeEvent>[],
  details = new Map<string, object>(),
  files = new Map<string, string[]>(),
) {
  const requested: string[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>((input) => {
    if (!(input instanceof URL)) throw new Error('Expected GitHub request URL');
    const route = input.pathname + input.search;
    requested.push(route);
    if (input.pathname.endsWith('events/public'))
      return Promise.resolve(Response.json(events));
    if (input.pathname.endsWith('/files'))
      return Promise.resolve(
        Response.json(
          (files.get(input.pathname) ?? ['src/actual-feature.ts']).map((filename) => ({
            filename,
          })),
        ),
      );
    const detail = details.get(input.pathname);
    return Promise.resolve(
      detail ? Response.json(detail) : new Response(null, { status: 404 }),
    );
  });
  return { client: createClient({ fetch }), requested };
}

function pullPath(repo: { slug: string }, number: number) {
  return `/repos/${repo.slug}/pulls/${number}`;
}

it('sorts verified merges by authoritative timestamp with stable ties and deduplicates events', async () => {
  const events = [
    mergeEvent(22, semantix.id),
    mergeEvent(7),
    mergeEvent(9),
    mergeEvent(9),
    mergeEvent(11),
    mergeEvent(13),
  ];
  const details = new Map([
    [pullPath(semantix, 22), mergeDetails(22, semantix.id, 50)],
    [pullPath(tachyron, 7), mergeDetails(7, tachyron.id, 49)],
    [pullPath(tachyron, 9), mergeDetails(9, tachyron.id, 49)],
    [pullPath(tachyron, 11), mergeDetails(11, tachyron.id, 20)],
    [pullPath(tachyron, 13), mergeDetails(13, tachyron.id, 40)],
  ]);
  const { client, requested } = mockGitHub(events, details);
  const snapshot = await observeActivity(client, profile, () => now);
  expect(snapshot.observedAt).toBe(new Date(now).toISOString());
  expect(snapshot.items.map((item) => [item.repositoryId, item.number])).toEqual([
    [semantix.id, 22],
    [tachyron.id, 9],
    [tachyron.id, 7],
    [tachyron.id, 13],
  ]);
  expect(requested.filter((url) => url === pullPath(tachyron, 9))).toHaveLength(1);
});

it('checks only authorized, recent public project merge events', async () => {
  const events = [
    { ...mergeEvent(1), public: false },
    { ...mergeEvent(2), actor: { id: 99 } },
    mergeEvent(3, 1487311139),
    { ...mergeEvent(4), created_at: '2026-10-01T10:00:00Z' },
    { ...mergeEvent(5), type: 'PushEvent' },
    { ...mergeEvent(6), payload: { action: 'opened', number: 6 } },
  ];
  const { client, requested } = mockGitHub(events);
  const result = await observeActivity(client, profile, () => now);
  expect(result.items).toEqual([]);
  expect(requested).toEqual(['/users/Yoruxyv/events/public?per_page=100']);
});

it.each([
  ['other author', { user: { id: 99, type: 'User' } }],
  ['automated actor', { user: { id: githubAccount.id, type: 'Bot' } }],
  ['missing author', { user: null }],
  ['unmerged change', { merged_at: null }],
  ['wrong PR', { number: 42 }],
  ['wrong repository', { base: { ref: 'main', repo: { id: 99 } } }],
  ['non-default branch', { base: { ref: 'release', repo: { id: tachyron.id } } }],
  ['old merge', { merged_at: '2026-10-01T10:00:00Z' }],
  ['future merge', { merged_at: '2026-12-09T10:00:00Z' }],
  ['dependency label', { labels: [{ name: 'Dependencies' }] }],
  ['release title', { title: 'chore(release): publish package' }],
] as const)('omits a detail response for %s', async (_name, override) => {
  const route = pullPath(tachyron, 1);
  const details = new Map([[route, { ...mergeDetails(1), ...override }]]);
  const { client, requested } = mockGitHub([mergeEvent(1)], details);
  expect((await observeActivity(client, profile, () => now)).items).toEqual([]);
  expect(requested).toHaveLength(2);
});

it('omits changes limited to routine automation paths and propagates incomplete reads', async () => {
  const route = pullPath(tachyron, 1);
  const events = [mergeEvent(1)];
  const details = new Map([[route, mergeDetails(1)]]);
  const { client } = mockGitHub(
    events,
    details,
    new Map([
      [route + '/files', ['package-lock.json', '.github/workflows/automation.yml']],
    ]),
  );
  expect((await observeActivity(client, profile, () => now)).items).toEqual([]);
  await expect(
    observeActivity(mockGitHub(events).client, profile, () => now),
  ).rejects.toThrow(/GitHub HTTP 404/);
});

it('rejects a malformed public merge event rather than reporting an empty feed', async () => {
  const invalid = { ...mergeEvent(1), payload: { action: 'merged', number: 0 } };
  await expect(
    observeActivity(mockGitHub([invalid]).client, profile, () => now),
  ).rejects.toThrow();
});

it('validates the static snapshot and distinguishes the offline fixture from the observed empty state', async () => {
  const read = (value: object) => () => Promise.resolve(JSON.stringify(value));
  const unavailable = vi.fn(() => Promise.reject(new Error('No activity observation')));
  const empty: ActivitySnapshot = {
    version: 1,
    observedAt: new Date(now).toISOString(),
    items: [],
  };
  await expect(loadActivity(false, unavailable, now)).resolves.toBeUndefined();
  expect(unavailable).not.toHaveBeenCalled();
  await expect(loadActivity(true, read(empty), now)).resolves.toEqual(empty);
  await expect(loadActivity(true, unavailable, now)).rejects.toThrow(
    /No activity observation/,
  );
  await expect(loadActivity(true, read(empty), now + 48 * 3600000)).rejects.toThrow(
    /stale/,
  );

  const merge = {
    repositoryId: tachyron.id,
    number: 1,
    title: 'Current work',
    mergedAt: new Date(now).toISOString(),
  };
  await expect(
    loadActivity(true, read({ ...empty, items: [merge, merge] }), now),
  ).rejects.toThrow(/duplicate/);
  await expect(
    loadActivity(
      true,
      read({ ...empty, items: [{ ...merge, repositoryId: 99 }] }),
      now,
    ),
  ).rejects.toThrow(/unapproved/);
  await expect(
    loadActivity(
      true,
      read({ ...empty, items: [{ ...merge, mergedAt: '2026-10-01T00:00:00Z' }] }),
      now,
    ),
  ).rejects.toThrow(/ineligible/);
});
