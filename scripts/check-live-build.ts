import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { repositoryUrl, snapshotSchema, summarize } from '@/contributions/model';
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
const rendered = nodes(parse(html.toString('utf8')))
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
    htmlSha256: createHash('sha256').update(html).digest('hex'),
    snapshotSha256: createHash('sha256').update(snapshotBytes).digest('hex'),
  }),
);
