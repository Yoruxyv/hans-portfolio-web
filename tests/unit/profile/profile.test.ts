// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { expect, it, vi } from 'vitest';
import { avatarBytes, loadProfile } from '@/profile/load';
import { githubAccount } from '@/profile/identity';
import { avatarByteLimit } from '@/profile/snapshot';
import { projectSelections } from '@/projects/definition';
import { acquireAvatar } from '../../../scripts/github/profile/avatar';
import { createClient } from '../../../scripts/github/client';
import { observeProfile } from '../../../scripts/github/profile/observe';
import { verifyAvatar } from '../../../scripts/media/verify-avatar';

const cdn = `https://avatars.githubusercontent.com/u/${githubAccount.id}?v=4`;
const image = await readFile('public/media/hans-github-avatar.png');
const publicUser = {
  id: githubAccount.id,
  type: 'User',
  login: githubAccount.login,
  avatar_url: cdn,
  email: 'ignored@example.invalid',
  bio: 'Ignored profile content',
};
const repositories = projectSelections.approved.map(({ repository }) => repository);
const requestedAt = new Date('2026-12-08T08:10:00Z');

function rasterResponse(bytes: Uint8Array, type = 'image/png') {
  return new Response(Uint8Array.from(bytes), { headers: { 'content-type': type } });
}

function requestUrl(input: Parameters<typeof fetch>[0] | undefined) {
  if (input instanceof Request) return input.url;
  if (input instanceof URL) return input.href;
  return input ?? '';
}

function apiFetch(patch?: { user?: object; repo?: object }) {
  return vi.fn<typeof fetch>((input) => {
    const url = new URL(requestUrl(input));
    if (url.pathname === `/user/${githubAccount.id}`)
      return Promise.resolve(Response.json({ ...publicUser, ...patch?.user }));
    const requested = repositories.find(
      (item) => '/repos/' + item.slug === url.pathname,
    );
    if (!requested) return Promise.resolve(new Response(null, { status: 404 }));
    return Promise.resolve(
      Response.json({
        id: requested.id,
        full_name: requested.slug,
        default_branch: 'main',
        private: false,
        visibility: 'public',
        ...patch?.repo,
      }),
    );
  });
}

const imageFetcher = () => Promise.resolve(rasterResponse(image));

it('decodes the emitted avatar even when the bytes match a valid digest and header', async () => {
  const avatar = await acquireAvatar(cdn, imageFetcher);
  const bytes = avatarBytes(avatar);
  await expect(verifyAvatar(bytes, avatar)).resolves.toBeUndefined();
  const shortened = bytes.subarray(0, Math.floor(bytes.length / 2));
  const truncated = {
    ...avatar,
    webp: shortened.toString('base64'),
    sha256: createHash('sha256').update(shortened).digest('hex'),
  };
  await expect(verifyAvatar(avatarBytes(truncated), truncated)).rejects.toThrow();
  const small = await sharp(bytes).resize(100, 100).webp().toBuffer();
  await expect(verifyAvatar(small, avatar)).rejects.toThrow(/dimensions disagree/);
  await expect(verifyAvatar(image, avatar)).rejects.toThrow();
});

it('observes only approved public identity and project fields and serves the avatar without credentials', async () => {
  const api = apiFetch();
  const cdnFetch = vi.fn<typeof fetch>(imageFetcher);
  const snapshot = await observeProfile(
    createClient({ token: 'fixture-api-token', fetch: api }),
    (url) => acquireAvatar(url, cdnFetch),
    () => requestedAt,
  );
  expect(api).toHaveBeenCalledTimes(5);
  expect(new Headers(api.mock.calls[0]?.[1]?.headers).get('authorization')).toBe(
    'Bearer fixture-api-token',
  );
  expect(cdnFetch).toHaveBeenCalledOnce();
  const [photoUrl, init] = cdnFetch.mock.calls[0] ?? [];
  expect(requestUrl(photoUrl)).toBe(cdn);
  expect(new Headers(init?.headers).has('authorization')).toBe(false);
  expect(init?.credentials).toBe('omit');
  expect(snapshot.profile).toEqual(githubAccount);
  expect(snapshot.repositories).toEqual(
    repositories.map((entry) => ({
      id: entry.id,
      slug: entry.slug,
      defaultBranch: 'main',
    })),
  );
  expect(snapshot.observedAt).toBe(requestedAt.toISOString());
  expect(snapshot.avatar.width).toBe(460);
  const optimized = avatarBytes(snapshot.avatar);
  expect(optimized.length).toBeLessThanOrEqual(avatarByteLimit);
  expect((await sharp(optimized).metadata()).format).toBe('webp');
  expect(JSON.stringify(snapshot)).not.toContain('ignored@example.invalid');
  await expect(
    loadProfile(
      true,
      () => Promise.resolve(JSON.stringify(snapshot)),
      requestedAt.getTime(),
    ),
  ).resolves.toEqual(snapshot);
});

it('accepts a redirected same-owner rename with the approved repository ID', async () => {
  const original = repositories.find(({ slug }) => slug.endsWith('/semantix'));
  if (!original) throw new Error('Expected the approved Semantix fixture.');
  const renamed = original.slug + '-renamed';
  const api = apiFetch();
  const fetcher: typeof fetch = (input, init) => {
    const url = new URL(requestUrl(input));
    if (url.pathname === '/repos/' + original.slug)
      return Promise.resolve(
        new Response(null, { status: 301, headers: { Location: '/repos/' + renamed } }),
      );
    if (url.pathname === '/repos/' + renamed)
      return Promise.resolve(
        Response.json({
          id: original.id,
          full_name: renamed,
          default_branch: 'main',
          private: false,
          visibility: 'public',
        }),
      );
    return api(input, init);
  };
  const snapshot = await observeProfile(
    createClient({ fetch: fetcher }),
    (url) => acquireAvatar(url, imageFetcher),
    () => requestedAt,
  );
  expect(snapshot.repositories.find(({ id }) => id === original.id)?.slug).toBe(
    renamed,
  );
  await expect(
    loadProfile(
      true,
      () => Promise.resolve(JSON.stringify(snapshot)),
      requestedAt.getTime(),
    ),
  ).resolves.toEqual(snapshot);
});

it.each([
  ['another account', { user: { id: 42 } }, /unexpected GitHub response/],
  ['renamed login', { user: { login: 'replacement' } }, /account login changed/],
  ['different repository', { repo: { id: 42 } }, /approved repository identity/],
  [
    'transferred repository',
    { repo: { full_name: 'another/example' } },
    /approved repository identity/,
  ],
  [
    'internal repository',
    { repo: { visibility: 'internal' } },
    /unexpected GitHub response/,
  ],
  ['private repository', { repo: { private: true } }, /unexpected GitHub response/],
] as const)(
  'rejects %s without retrieving the avatar',
  async (_name, override, message) => {
    const avatar = vi.fn<typeof acquireAvatar>();
    await expect(
      observeProfile(createClient({ fetch: apiFetch(override) }), avatar),
    ).rejects.toThrow(message);
    expect(avatar).not.toHaveBeenCalled();
  },
);

it('follows a bounded same-account redirect and accepts a verified JPEG or WebP', async () => {
  const source = sharp(image).resize(96, 96);
  const jpeg = await source.clone().jpeg().toBuffer();
  const webp = await source.clone().webp().toBuffer();
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: '?v=5' } }),
    )
    .mockResolvedValueOnce(rasterResponse(jpeg, 'image/jpeg'))
    .mockResolvedValueOnce(rasterResponse(webp, 'image/webp'));
  await expect(acquireAvatar(cdn, fetcher)).resolves.toMatchObject({
    width: 96,
    height: 96,
  });
  expect(requestUrl(fetcher.mock.calls[1]?.[0])).toMatch(/\?v=5$/u);
  await expect(acquireAvatar(cdn, fetcher)).resolves.toMatchObject({
    width: 96,
    height: 96,
  });
});

it.each([
  ['https://untrusted.invalid/u/224712928', /approved GitHub account/],
  ['https://avatars.githubusercontent.com/u/7', /approved GitHub account/],
  [
    'https://user@avatars.githubusercontent.com/u/224712928',
    /credentials or fragments/,
  ],
  [
    'https://avatars.githubusercontent.com/u/224712928#fragment',
    /credentials or fragments/,
  ],
] as const)(
  'rejects an invalid avatar location without requesting it',
  async (location, message) => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(acquireAvatar(location, fetcher)).rejects.toThrow(message);
    expect(fetcher).not.toHaveBeenCalled();
  },
);

it('rejects a foreign redirect, missing Location and redirect loops', async () => {
  const redirect = (location?: string) =>
    new Response(null, {
      status: 302,
      ...(location ? { headers: { location } } : {}),
    });
  const invalid = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(redirect('https://example.invalid/avatar'));
  await expect(acquireAvatar(cdn, invalid)).rejects.toThrow(/approved GitHub account/);
  expect(invalid).toHaveBeenCalledOnce();
  await expect(acquireAvatar(cdn, () => Promise.resolve(redirect()))).rejects.toThrow(
    /redirect could not be followed/,
  );
  const loop = vi.fn<typeof fetch>(() => Promise.resolve(redirect(cdn)));
  await expect(acquireAvatar(cdn, loop)).rejects.toThrow(
    /redirect could not be followed/,
  );
  expect(loop).toHaveBeenCalledTimes(3);
});

it.each([
  [
    'oversize header',
    () =>
      new Response(null, {
        headers: { 'content-type': 'image/png', 'content-length': '2000001' },
      }),
    /byte limit/,
  ],
  ['oversize stream', () => rasterResponse(new Uint8Array(2_000_001)), /byte limit/],
  [
    'unsupported MIME',
    () => rasterResponse(image, 'text/html'),
    /approved raster type/,
  ],
  [
    'empty response',
    () => new Response(null, { headers: { 'content-type': 'image/png' } }),
    /was empty/,
  ],
  [
    'mislabeled bytes',
    () => rasterResponse(new Uint8Array(20)),
    /approved raster format/,
  ],
  ['unreadable PNG', () => rasterResponse(image.subarray(0, 20)), /unreadable image/],
] as const)('rejects an avatar with %s', async (_name, response, message) => {
  await expect(acquireAvatar(cdn, () => Promise.resolve(response()))).rejects.toThrow(
    message,
  );
});

it('rejects out-of-bounds image dimensions and sanitizes a transport error', async () => {
  const tiny = await sharp(image).resize(12, 12).png().toBuffer();
  await expect(
    acquireAvatar(cdn, () => Promise.resolve(rasterResponse(tiny))),
  ).rejects.toThrow(/dimensions are unsupported/);
  await expect(
    acquireAvatar(cdn, () => Promise.reject(new Error('sensitive URL fixture'))),
  ).rejects.toThrow('GitHub avatar request failed or returned an unreadable image.');
});

it('uses the fixture path, rejects stale observations and checks generated bytes and repository membership', async () => {
  const avatar = await acquireAvatar(cdn, imageFetcher);
  const good = await observeProfile(
    createClient({ fetch: apiFetch() }),
    () => Promise.resolve(avatar),
    () => requestedAt,
  );
  const read = (snapshot: object) => () => Promise.resolve(JSON.stringify(snapshot));
  const root = requestedAt.getTime();
  const unavailable = vi.fn(() => Promise.reject(new Error('must use fallback')));
  await expect(loadProfile(false, unavailable, root)).resolves.toBeUndefined();
  expect(unavailable).not.toHaveBeenCalled();
  await expect(
    loadProfile(true, read(good), root + 48 * 60 * 60 * 1000),
  ).rejects.toThrow(/stale/);
  await expect(loadProfile(true, read(good), root - 10 * 60 * 1000)).rejects.toThrow(
    /future-dated/,
  );
  await expect(
    loadProfile(
      true,
      read({ ...good, profile: { ...good.profile, login: 'changed' } }),
      root,
    ),
  ).rejects.toThrow(/unapproved login/);
  await expect(
    loadProfile(true, read({ ...good, repositories: [] }), root),
  ).rejects.toThrow(/each approved repository/);
  const first = good.repositories[0];
  if (!first) throw new Error('Fixture lacks an approved repository.');
  const other = good.repositories.find(
    (repo) =>
      repo.id !== first.id && repo.slug.split('/')[0] === first.slug.split('/')[0],
  );
  if (!other) throw Error('Missing same-owner repository');
  await expect(
    loadProfile(
      true,
      read({
        ...good,
        repositories: good.repositories.map((repo) =>
          repo === other ? { ...repo, slug: first.slug.toUpperCase() } : repo,
        ),
      }),
      root,
    ),
  ).rejects.toThrow(/duplicate repository slug/i);
  await expect(
    loadProfile(
      true,
      read({
        ...good,
        repositories: [{ ...first, id: 42 }, ...good.repositories.slice(1)],
      }),
      root,
    ),
  ).rejects.toThrow(/unapproved repository/);
  expect(() => avatarBytes({ ...avatar, sha256: 'a'.repeat(64) })).toThrow(
    /verification/,
  );
  expect(() => avatarBytes({ ...avatar, width: 80 })).toThrow(/dimensions disagree/);
  const incorrect = Buffer.from('not-image');
  expect(() =>
    avatarBytes({
      ...avatar,
      webp: incorrect.toString('base64'),
      sha256: createHash('sha256').update(incorrect).digest('hex'),
    }),
  ).toThrow(/must be WebP/);
});
