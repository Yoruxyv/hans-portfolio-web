// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import provenance from '@/content/provenance.json';
import {
  gitBlobSha,
  lazyImageBudget,
  projectScreenshots,
  screenshotFacts,
  screenshotPixelLimit,
  selectedScreenshotNames,
} from '@/projects/media';
import { avatarByteLimit } from '@/profile/snapshot';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    source: { type: 'string' },
    rights: { type: 'string' },
    replace: { type: 'string' },
    webp: { type: 'boolean' },
    output: { type: 'string' },
  },
});
const [input] = positionals;
const source = URL.parse(values.source ?? '');
if (
  positionals.length !== 1 ||
  !input ||
  source?.protocol !== 'https:' ||
  source.username ||
  source.password ||
  !values.rights?.trim()
)
  throw new Error(
    'Provide a local screenshot, a credential-free HTTPS --source, and a --rights note.',
  );
if (values.output && (!values.webp || !values.output.toLowerCase().endsWith('.webp')))
  throw new Error('Use --webp with a new .webp destination. Omit --output to preview.');
if (values.replace && !selectedScreenshotNames.has(values.replace))
  throw new Error('--replace must name a currently selected screenshot key.');

const original = await readFile(input);
const originalFacts = await screenshotFacts(original);
const candidate = values.webp
  ? await sharp(original, { limitInputPixels: screenshotPixelLimit })
      .webp({ lossless: true, effort: 5 })
      .toBuffer()
  : original;
const facts = await screenshotFacts(candidate);
const existing = projectScreenshots
  .filter(({ name }) => selectedScreenshotNames.has(name) && name !== values.replace)
  .reduce(
    (sum, item) => sum + item.bytes,
    provenance.profile_avatar.bytes + avatarByteLimit,
  );
const projected = existing + candidate.length;
console.log(
  JSON.stringify(
    {
      source: source.href,
      rights: values.rights,
      original: { ...originalFacts, gitBlobSha: gitBlobSha(original) },
      proposed: facts,
      projectedLazyBytes: projected,
      budget: lazyImageBudget,
    },
    null,
    2,
  ),
);
if (projected > lazyImageBudget)
  throw new Error('The proposed screenshot exceeds the existing live image budget.');
if (values.output) await writeFile(values.output, candidate, { flag: 'wx' });
