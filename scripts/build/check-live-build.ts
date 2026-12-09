import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { loadActivity } from '@/activity/load';
import { repositoryUrl, snapshotSchema, summarize } from '@/contributions/model';
import { loadProfile } from '@/profile/load';
import { avatarPath } from '@/profile/snapshot';
import { nodes } from './check-links';

const snapshotBytes = await readFile('src/contributions/live.json');
const snapshot = snapshotSchema.parse(JSON.parse(snapshotBytes.toString('utf8')));
assert.equal(snapshot.source, 'github');
const html = await readFile('dist/index.html');
const expected = snapshot.repositories
  .flatMap((repo) =>
    repo.pulls.map((pull) => [
      `${repositoryUrl(repo)}/pull/${pull.number}`,
      pull.categories.join(' '),
    ]),
  )
  .sort();
const attr = (node: DefaultTreeAdapterTypes.Element, name: string) =>
  node.attrs.find((entry) => entry.name === name)?.value;
const elements = nodes(parse(html.toString('utf8')));
const profile = await loadProfile(true);
assert(profile);
const avatar = elements.find((node) =>
  attr(node, 'class')?.split(' ').includes('profile-photo'),
);
assert(
  avatar && attr(avatar, 'src')?.endsWith('/' + avatarPath(profile.avatar.sha256)),
  'The build must render the locally synchronized avatar',
);
const activity = await loadActivity(true);
assert(activity);
const activityLinks = elements
  .filter((node) => attr(node, 'data-recent-merge') !== undefined)
  .map((node) => attr(node, 'href'));
const projectById = new Map(
  profile.repositories.map((entry) => [entry.id, entry.slug]),
);
const expectedActivity = activity.items.map((item) => {
  const name = projectById.get(item.repositoryId);
  assert(name);
  return `https://github.com/${name}/pull/${item.number}`;
});
assert.deepEqual(
  activityLinks,
  expectedActivity,
  'The build must render the observed public merges',
);
const rendered = elements
  .filter((row) => attr(row, 'class') === 'pr-row')
  .map((row) => {
    const link = nodes(row).find((child) => attr(child, 'class') === 'pr-title');
    return [link && attr(link, 'href'), attr(row, 'data-categories')];
  })
  .sort();
assert.deepEqual(
  rendered,
  expected,
  'Rendered PR identities and categories must reconcile',
);

console.log(
  JSON.stringify({
    ...summarize(snapshot.repositories),
    activityCount: activity.items.length,
    activityObservedAt: activity.observedAt,
    profileObservedAt: profile.observedAt,
    avatarSha256: profile.avatar.sha256,
    htmlSha256: createHash('sha256').update(html).digest('hex'),
    snapshotSha256: createHash('sha256').update(snapshotBytes).digest('hex'),
  }),
);
