import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { siteBase } from './scripts/build/site-base.ts';

const visualFixture = process.env.PORTFOLIO_VISUAL_CONTENT === '1';
if (visualFixture && process.env.PORTFOLIO_REQUIRE_LIVE === '1') {
  throw new Error('Visual fixtures require an offline build.');
}
const fixtureDirectory = fileURLToPath(
  new URL('./tests/fixtures/visual/', import.meta.url),
).replaceAll('\\', '/');

export default defineConfig({
  vite: {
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
  site: 'https://yoruxyv.github.io',
  build: { inlineStylesheets: 'never' },
});
