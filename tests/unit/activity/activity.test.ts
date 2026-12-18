// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it, vi } from 'vitest';
import { loadActivity } from '@/activity/load';
import { activitySnapshotSchema, type ActivitySnapshot } from '@/activity/model';
import {
  activityLink,
  formatActivityTitle,
  formatSyncTime,
} from '@/activity/presentation';
import { githubAccount } from '@/profile/identity';
import type { ProfileSnapshot } from '@/profile/snapshot';
import { projectDefinition, projectSelections } from '@/projects/definition';
import { createClient } from '../../../scripts/github/client';
import { observeActivity } from '../../../scripts/github/activity/observe';
import { activityFixture } from '../../fixtures/activity-budget';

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

it('bounds the four-entry budget fixture at the accepted name and title limits', async () => {
  const at = new Date(now).toISOString();
  const maximum = activityFixture('maximum', at);
  for (const variant of ['empty', 'short', 'maximum'] as const) {
    const snapshot = activityFixture(variant, at);
    expect(snapshot.items).toHaveLength(variant === 'empty' ? 0 : 4);
    await expect(
      loadActivity(true, () => Promise.resolve(JSON.stringify(snapshot)), now),
    ).resolves.toEqual(snapshot);
  }
  for (const { personal, title } of maximum.items) {
    expect(personal?.name).toHaveLength(100);
    expect(title).toHaveLength(160);
    expect(Buffer.byteLength(title)).toBeGreaterThan(440);
  }
  const first = maximum.items[0];
  if (!first?.personal) throw new Error('Missing personal budget fixture');
  const tooLong = { ...first.personal, name: first.personal.name + 'x' };
  for (const items of [
    [{ ...first, personal: tooLong }],
    [{ ...first, title: first.title + 'x' }],
    [...maximum.items, { ...first, number: 1 }],
  ]) {
    expect(activitySnapshotSchema.safeParse({ ...maximum, items }).success).toBe(false);
  }
});

function repositoryFixture(key: string) {
  const repo = projectSelections.approved.find(({ id }) => id === key)?.repository;
  if (!repo)
    throw new Error('The activity test needs its approved repository fixture.');
  return repo;
}
const tachyron = repositoryFixture('tachyron');
const semantix = repositoryFixture('semantix');
const organization = repositoryFixture('pangankita');
const personal = { id: 501, slug: 'Yoruxyv/New-tool' };
function slugFor(id: number) {
  return (
    [personal, tachyron, semantix, organization].find((repo) => repo.id === id)?.slug ??
    'another-owner/tool'
  );
}
const profile: ProfileSnapshot = {
  version: 1,
  observedAt: new Date(now).toISOString(),
  profile: githubAccount,
  avatar: { webp: 'unused', sha256: 'a'.repeat(64), width: 460, height: 460 },
  repositories: [tachyron, semantix, organization].map((repo) => ({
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
    repo: { id, name: slugFor(id) },
    created_at: new Date(Date.UTC(2026, 11, 8, hour)).toISOString(),
    payload: { action: 'merged', number },
  };
}

function baseRepo(id: number) {
  return {
    id,
    full_name: slugFor(id),
    owner: { id: id === organization.id ? 123 : githubAccount.id },
    private: false,
    visibility: 'public',
    fork: false,
    archived: false,
    default_branch: 'main',
  };
}

function mergeDetails(number: number, id: number = tachyron.id, minute = 0) {
  return {
    number,
    title: 'Implement public feature',
    merged: true,
    changed_files: 1,
    merged_at: new Date(Date.UTC(2026, 11, 8, 6, minute)).toISOString(),
    user: { id: githubAccount.id, type: 'User' },
    base: { ref: 'main', repo: baseRepo(id) },
    labels: [],
  };
}

function mockGitHub(
  events: ReturnType<typeof mergeEvent>[],
  details = new Map<string, object>(),
  files = new Map<string, string[]>(),
  morePages: (object[] | null)[] = [],
) {
  const requested: string[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>((input) => {
    if (!(input instanceof URL)) throw new Error('Expected GitHub request URL');
    const route = input.pathname + input.search;
    requested.push(route);
    if (input.pathname.endsWith('events/public')) {
      const page = Number(input.searchParams.get('page') ?? 1);
      const body = page === 1 ? events : morePages[page - 2];
      const headers = new Headers();
      if (page <= morePages.length)
        headers.set(
          'link',
          `<https://api.github.com/user/123/events/public?page=${page + 1}>; rel="next"`,
        );
      return Promise.resolve(
        body ? Response.json(body, { headers }) : new Response(null, { status: 403 }),
      );
    }
    if (input.pathname.endsWith('/files'))
      return Promise.resolve(
        Response.json(
          (
            files.get(route) ??
            files.get(input.pathname) ?? ['src/actual-feature.ts']
          ).map((filename) => ({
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

it('checks older leads but stops reading files once four ranked merges qualify', async () => {
  const events = Array.from({ length: 11 }, (_, index) =>
    mergeEvent(index + 1, personal.id, 7),
  );
  const details = new Map<string, object>();
  for (const event of events) {
    const { number } = event.payload;
    event.payload.action = 'closed';
    details.set(pullPath(personal, number), {
      ...mergeDetails(number, personal.id),
      merged: false,
      merged_at: null,
    });
  }
  for (const number of [12, 13, 14, 15, 16]) {
    events.push(mergeEvent(number, personal.id));
    details.set(pullPath(personal, number), {
      ...mergeDetails(number, personal.id),
      title: number === 16 ? 'ci: refresh checks' : 'New feature',
    });
  }
  events.push(mergeEvent(17, personal.id, 5));
  details.set(pullPath(personal, 17), mergeDetails(17, personal.id, -1));
  const { client, requested } = mockGitHub(events, details);
  const snapshot = await observeActivity(client, profile, () => now);
  expect(snapshot.items.map((item) => item.number)).toEqual([15, 14, 13, 12]);
  expect(requested).toContain(pullPath(personal, 17));
  expect(requested).toHaveLength(22);
  expect(requested.filter((route) => route.includes('/files?'))).toHaveLength(4);
});

it.each([55, 0, -1])(
  'matches exhaustive merge ranking with time offset %i',
  async (minute) => {
    // The only lead for #5 can be its earlier unmerged closure. A reopen and
    // subsequent merge need not appear in the public event feed.

    for (const status of ['eligible', 'archived', 'automation', 'unmerged']) {
      for (const seenAgain of [false, true]) {
        const rows = [1, 2, 3, 4, 5, 6].map((number) => {
          const repo = number === 6 ? semantix : tachyron;
          const detail = mergeDetails(number, repo.id, number === 5 ? minute : 0);
          const event = mergeEvent(number, repo.id, number === 5 ? 4 : 7);
          if (number === 5) {
            event.payload.action = 'closed';
            detail.base.repo.archived = status === 'archived';
          }
          const route = pullPath(repo, number);
          return { number, repo, detail, event, route };
        });
        const candidate = rows.find((r) => r.number === 5);
        if (!candidate) throw Error('Missing late merge');
        const events = rows.map((r) => r.event);
        const excluded = mergeEvent(42, 1487311139);
        excluded.repo.name = 'Yoruxyv/yoruxyv-portfolio-web';
        events.push(candidate.event, excluded);
        if (seenAgain) events.unshift(mergeEvent(5, tachyron.id, 7));
        const details = new Map(
          rows.map(({ route, detail, number }) => [
            route,
            number === 5 && status === 'unmerged'
              ? { ...detail, merged: false, merged_at: null }
              : detail,
          ]),
        );
        const files = new Map([
          [
            candidate.route + '/files',
            [status === 'automation' ? '.github/workflows/build.yml' : 'src/new.ts'],
          ],
        ]);
        // Enumerate authoritative facts independently of event ordering,
        // candidate acquisition, eligibility predicates and the production comparator.
        const expected = rows
          .filter((r) => r.number !== 5 || status === 'eligible')
          .sort(
            (a, b) =>
              b.detail.merged_at.localeCompare(a.detail.merged_at) ||
              a.repo.id - b.repo.id ||
              b.number - a.number,
          )
          .slice(0, 4)
          .map((r) => [r.repo.id, r.number, r.detail.merged_at]);
        const { client, requested } = mockGitHub(events, details, files);
        const { items } = await observeActivity(client, profile, () => now);
        expect(
          items.map((i) => [i.repositoryId, i.number, i.mergedAt]),
          JSON.stringify({ minute, status, seenAgain }),
        ).toEqual(expected);
        expect(requested.filter((path) => path.endsWith('/5'))).toEqual([
          candidate.route,
        ]);
        expect(requested.filter((path) => /\/pulls\/\d+$/.test(path))).toHaveLength(6);
        expect(
          requested.filter((path) => path.includes('/files?')).length,
        ).toBeLessThanOrEqual(5);
      }
    }
  },
);

it('truncates titles on a Unicode boundary within 160 UTF-16 units', async () => {
  for (const [prefix, suffix, expected] of [
    ['語'.repeat(159), '🚀 launch', ''],
    ['中'.repeat(158), '🚀!', '🚀'],
    ['a'.repeat(159), 'é中', 'é'],
    ['🌙'.repeat(80), '夜', ''],
    ['Perbaiki ', '夜空 🌠', '夜空 🌠'],
  ] as const) {
    const details = new Map([
      [pullPath(tachyron, 1), { ...mergeDetails(1), title: prefix + suffix }],
    ]);
    const result = await observeActivity(
      mockGitHub([mergeEvent(1)], details).client,
      profile,
      () => now,
    );
    expect(result.items[0]?.title).toBe(prefix + expected);
  }
});

it('rejects a repeated path on a later page even after seeing a feature', async () => {
  const route = pullPath(personal, 1);
  const details = new Map([
    [route, { ...mergeDetails(1, personal.id), changed_files: 101 }],
  ]);
  const files = new Map([
    [route + '/files', Array.from({ length: 100 }, (_, i) => 'src/' + String(i))],
    [route + '/files?per_page=100&page=2', ['src/0']],
  ]);
  const { client } = mockGitHub([mergeEvent(1, personal.id)], details, files);
  await expect(observeActivity(client, profile, () => now)).rejects.toThrow(
    /reconcile/,
  );
});

it('checks only authorized, recent public project merge events', async () => {
  const events = [
    { ...mergeEvent(1), public: false },
    { ...mergeEvent(2), actor: { id: 99 } },
    mergeEvent(3, 999),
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
  [1487311139, 'yoruxyv-portfolio-web'],
  [1045600579, 'Yoruxyv'],
] as const)(
  'excludes repository %i (%s) before PR lookup and on reload',
  async (id, name) => {
    const event = mergeEvent(1, id);
    event.repo.name = `Yoruxyv/${name}`;
    const { client, requested } = mockGitHub([event]);
    expect((await observeActivity(client, profile, () => now)).items).toEqual([]);
    expect(requested).toEqual(['/users/Yoruxyv/events/public?per_page=100']);
    const observedAt = new Date(now).toISOString();
    const item = {
      repositoryId: id,
      personal: { ownerId: githubAccount.id, name },
      number: 1,
      title: 'Update docs',
      mergedAt: observedAt,
    };
    const read = () =>
      Promise.resolve(JSON.stringify({ version: 1, observedAt, items: [item] }));
    await expect(loadActivity(true, read, now)).rejects.toThrow(/unapproved/);
  },
);

it.each([
  ['other author', { user: { id: 99, type: 'User' } }],
  ['automated actor', { user: { id: githubAccount.id, type: 'Bot' } }],
  ['missing author', { user: null }],
  ['unmerged change', { merged: false, merged_at: null }],
  ['non-default branch', { base: { ref: 'release', repo: baseRepo(tachyron.id) } }],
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
  const details = new Map([[route, { ...mergeDetails(1), changed_files: 2 }]]);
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

it('discovers personal and approved organization merges across short pages without changing cards', async () => {
  const event = mergeEvent(7, personal.id);
  const closed = { ...event, payload: { action: 'closed', number: 7 } };
  const details = new Map([
    [pullPath(personal, 7), mergeDetails(7, personal.id, 1)],
    [pullPath(organization, 5), mergeDetails(5, organization.id)],
  ]);
  const { client, requested } = mockGitHub(
    [mergeEvent(5, organization.id)],
    details,
    undefined,
    [[closed], [mergeEvent(5, organization.id)], null],
  );
  const snapshot = await observeActivity(client, profile, () => now);
  expect(requested).toEqual([
    '/users/Yoruxyv/events/public?per_page=100',
    '/users/Yoruxyv/events/public?per_page=100&page=2',
    '/users/Yoruxyv/events/public?per_page=100&page=3',
    pullPath(personal, 7),
    pullPath(organization, 5),
    pullPath(personal, 7) + '/files?per_page=100',
    pullPath(organization, 5) + '/files?per_page=100',
  ]);
  const loaded = await loadActivity(
    true,
    () => Promise.resolve(JSON.stringify(snapshot)),
    now,
  );
  expect(loaded?.items.map((item) => item.repositoryId)).toEqual([
    personal.id,
    organization.id,
  ]);
  const projects = new Map([
    [
      organization.id,
      { name: 'PanganKita', repo: 'https://github.com/' + organization.slug },
    ],
  ]);
  expect(loaded?.items.map((item) => activityLink(item, projects))).toEqual([
    { project: 'New-tool', href: 'https://github.com/Yoruxyv/New-tool/pull/7' },
    {
      project: 'PanganKita',
      href: 'https://github.com/PanganKita-Labs/android/pull/5',
    },
  ]);
  expect(projectSelections.featured?.id).toBe('tachyron');
  expect(projectSelections.highlighted.map((p) => p.id)).toEqual([
    'tachyron',
    'semantix',
    'repoditor',
    'pangankita',
  ]);
});

it('honors exclusions by ID or case-insensitive slug in discovery and stored activity', async () => {
  for (const { repository } of projectDefinition.projects.filter(
    (p) => !p.recentWork,
  )) {
    for (const [id, slug] of [
      [repository.id, personal.slug],
      [personal.id, repository.slug.toUpperCase()],
    ] as const) {
      const event = mergeEvent(1, id);
      event.repo.name = slug;
      const { client, requested } = mockGitHub([event]);
      expect((await observeActivity(client, profile, () => now)).items).toEqual([]);
      expect(requested).toHaveLength(1);
      const observedAt = new Date(now).toISOString();
      const item = {
        repositoryId: id,
        personal: { ownerId: githubAccount.id, name: slug.split('/')[1] },
        number: 1,
        title: 'Update',
        mergedAt: observedAt,
      };
      const read = () =>
        Promise.resolve(JSON.stringify({ version: 1, observedAt, items: [item] }));
      await expect(loadActivity(true, read, now)).rejects.toThrow(/unapproved/);
    }
  }
});

it('honors a personal opt-out by ID even after a rename, including on snapshot reload', async () => {
  const details = new Map([[pullPath(personal, 1), mergeDetails(1, personal.id)]]);
  const events = [mergeEvent(1, personal.id)];
  const snapshot = await observeActivity(
    mockGitHub(events, details).client,
    profile,
    () => now,
  );
  expect(snapshot.items).toHaveLength(1);
  projectDefinition.projects.push({
    id: 'excluded',
    name: 'Excluded',
    repository: { id: personal.id, slug: 'Yoruxyv/old-name' },
    highlighted: false,
    recentWork: false,
  });
  try {
    const { client, requested } = mockGitHub(events, details);
    expect((await observeActivity(client, profile, () => now)).items).toEqual([]);
    expect(requested).toHaveLength(1);
    await expect(
      loadActivity(true, () => Promise.resolve(JSON.stringify(snapshot)), now),
    ).rejects.toThrow(/unapproved/);
  } finally {
    projectDefinition.projects.pop();
  }
});

it.each([
  ['private', { private: true }],
  ['internal', { visibility: 'internal' }],
  ['fork', { fork: true }],
  ['archived', { archived: true }],
  ['different owner ID', { owner: { id: 99 } }],
  ['transferred', { full_name: 'Other/New-tool' }],
  ['reused catalog slug', { full_name: tachyron.slug }],
  ['non-default destination', { default_branch: 'trunk' }],
] as const)(
  'skips a discovered repository with %s before reading files',
  async (_name, override) => {
    const detail = mergeDetails(1, personal.id);
    const repo = { ...detail.base.repo, ...override };
    const details = new Map([
      [pullPath(personal, 1), { ...detail, base: { ref: 'main', repo } }],
    ]);
    const { client, requested } = mockGitHub([mergeEvent(1, personal.id)], details);
    expect((await observeActivity(client, profile, () => now)).items).toEqual([]);
    expect(requested).toHaveLength(2);
  },
);

it.each([
  ['wrong PR', { number: 42 }],
  ['wrong repository', { base: { ref: 'main', repo: baseRepo(99) } }],
  ['incomplete base', { base: { ref: 'main', repo: { id: tachyron.id } } }],
  ['inconsistent merge', { merged: false }],
  [
    'stale profile',
    {
      base: {
        ref: 'main',
        repo: { ...baseRepo(tachyron.id), default_branch: 'trunk' },
      },
    },
  ],
  ['incomplete changes', { changed_files: 2 }],
] as const)('fails the observation on %s', async (_name, override) => {
  const details = new Map([
    [pullPath(tachyron, 1), { ...mergeDetails(1), ...override }],
  ]);
  await expect(
    observeActivity(mockGitHub([mergeEvent(1)], details).client, profile, () => now),
  ).rejects.toThrow();
});

it('fails on a missing or malformed later page even after finding a candidate', async () => {
  const details = new Map([[pullPath(tachyron, 1), mergeDetails(1)]]);
  for (const page of [null, [{}]]) {
    const { client } = mockGitHub([mergeEvent(1)], details, undefined, [page]);
    await expect(observeActivity(client, profile, () => now)).rejects.toThrow(
      /Public project activity/,
    );
  }
});

it('checks the next files page when only maintenance paths are visible on the first', async () => {
  const route = pullPath(personal, 1);
  const details = new Map([
    [route, { ...mergeDetails(1, personal.id), changed_files: 101 }],
  ]);
  const files = new Map([
    [route + '/files', Array.from({ length: 100 }, (_, i) => `.github/${i}`)],
    [route + '/files?per_page=100&page=2', ['src/change.ts']],
  ]);
  const { client } = mockGitHub([mergeEvent(1, personal.id)], details, files);
  expect((await observeActivity(client, profile, () => now)).items).toHaveLength(1);
});

it('rejects unsafe, conflicting or unauthorized personal snapshot identities', async () => {
  const item = {
    repositoryId: personal.id,
    number: 1,
    title: 'Feature',
    mergedAt: new Date(now).toISOString(),
    personal: { ownerId: githubAccount.id, name: 'New-tool' },
  };
  for (const items of [
    [{ ...item, personal: { ...item.personal, name: '../escape' } }],
    [{ ...item, personal: { ...item.personal, ownerId: 99 } }],
    [{ ...item, repositoryId: tachyron.id }],
    [item, { ...item, repositoryId: 502 }],
    [item, { ...item, number: 2, personal: { ...item.personal, name: 'Another' } }],
  ]) {
    const snapshot = { version: 1, observedAt: item.mergedAt, items };
    await expect(
      loadActivity(true, () => Promise.resolve(JSON.stringify(snapshot)), now),
    ).rejects.toThrow();
  }
});
