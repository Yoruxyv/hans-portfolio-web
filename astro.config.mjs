// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { captureClientChunks } from './scripts/performance/performance-accounting.ts';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { siteBase } from './scripts/build/site-base.ts';
import { canonicalHome } from '@/seo/site.ts';

const visualFixture = process.env.PORTFOLIO_VISUAL_CONTENT === '1';
if (visualFixture && process.env.PORTFOLIO_REQUIRE_LIVE === '1') {
  throw new Error('Visual fixtures require an offline build.');
}
const fixtureDirectory = fileURLToPath(
  new URL('./tests/fixtures/visual/', import.meta.url),
).replaceAll('\\', '/');

export default defineConfig({
  integrations: [captureClientChunks()],
  vite: {
    build: { modulePreload: false },
    resolve: {
      alias: visualFixture
        ? [
            {
              find: /^@\/content\/(profile|projects|stories|provenance)\.json$/,
              replacement: fixtureDirectory + '$1.json',
            },
          ]
        : [],
    },
  },
  output: 'static',
  scopedStyleStrategy: 'where',
  base: siteBase(process.env.PORTFOLIO_BASE),
  site: canonicalHome().origin,
  build: { inlineStylesheets: 'never' },
});
