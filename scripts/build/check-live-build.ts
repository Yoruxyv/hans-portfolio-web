import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { loadActivity } from '@/activity/load';
import {
  categoryNames,
  repositoryUrl,
  snapshotSchema,
  summarize,
} from '@/contributions/model';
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
      pull.categories.map((category) => categoryNames[category]).join(' '),
    ]),
  )
  .sort();
const attr = (node: DefaultTreeAdapterTypes.Element, name: string) =>
  node.attrs.find((entry) => entry.name === name)?.value;
const text = (element: DefaultTreeAdapterTypes.Element) =>
  element.childNodes
    .map((node) => ('value' in node ? node.value : ''))
    .join('')
    .trim();
const hasClass = (node: DefaultTreeAdapterTypes.Element, name: string) =>
  attr(node, 'class')?.split(' ').includes(name);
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
  .filter((row) => hasClass(row, 'pr-row'))
  .map((row) => {
    const children = nodes(row);
    const link = children.find((child) => hasClass(child, 'pr-title'));
    const labels = children.filter((child) => hasClass(child, 'tag')).map(text);
    return [link && attr(link, 'href'), attr(row, 'data-categories'), labels.join(' ')];
  })
  .sort();
assert.deepEqual(
  rendered,
  expected,
  'Rendered PR identities, category keys and visible labels must reconcile',
);

const summary = summarize(snapshot.repositories);
const renderedCounts = elements
  .filter((element) => element.tagName === 'button' && attr(element, 'data-category'))
  .map((button) => {
    const count = nodes(button).find((child) => hasClass(child, 'filter-count'));
    return [attr(button, 'data-category'), count && text(count)];
  })
  .sort();
assert.deepEqual(
  renderedCounts,
  Object.entries(summary.counts)
    .map(([key, count]) => [key, String(count)])
    .sort(),
  'Archive filter counts must reconcile with the observed categories',
);

console.log(
  JSON.stringify({
    ...summary,
    activityCount: activity.items.length,
    contributionsObservedAt: snapshot.observedAt,
    activityObservedAt: activity.observedAt,
    profileObservedAt: profile.observedAt,
    avatarSha256: profile.avatar.sha256,
    htmlSha256: createHash('sha256').update(html).digest('hex'),
    snapshotSha256: createHash('sha256').update(snapshotBytes).digest('hex'),
  }),
);
