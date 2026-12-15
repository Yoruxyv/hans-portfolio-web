// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFileSync } from 'node:child_process';
import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'parse5';
import { nodes } from '../build/check-links';
import { checkedArtifactFiles, normalizeUrl } from './external-links.ts';

const pages = globSync('dist/**/*.html');
if (pages.length === 0) throw new Error('No rendered HTML found.');
const urls = new Set<string>();
for (const page of pages) {
  for (const node of nodes(parse(readFileSync(page, 'utf8')))) {
    for (const { name, value } of node.attrs) {
      const candidates =
        name === 'srcset'
          ? value.split(',').map((entry) => entry.trim().split(/\s+/)[0] ?? '')
          : ['href', 'src', 'poster', 'cite', 'action', 'content'].includes(name)
            ? [value]
            : [];
      for (const candidate of candidates) {
        const url = normalizeUrl(candidate);
        if (url) urls.add(url);
      }
    }
  }
}

const production = process.env.PORTFOLIO_REQUIRE_LIVE === '1';
const observations = production
  ? ['contributions', 'profile', 'activity'].map((source) => {
      const snapshot: unknown = JSON.parse(
        readFileSync(`src/${source}/live.json`, 'utf8'),
      );
      if (
        !snapshot ||
        typeof snapshot !== 'object' ||
        !('observedAt' in snapshot) ||
        typeof snapshot.observedAt !== 'string'
      )
        throw new Error(`Missing synchronized ${source} observation.`);
      return snapshot.observedAt;
    })
  : [];
mkdirSync('.quality', { recursive: true });
writeFileSync(
  '.quality/rendered-links.json',
  JSON.stringify({
    revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    production,
    observations,
    urls: [...urls].sort(),
    localFiles: checkedArtifactFiles('dist'),
  }),
);
