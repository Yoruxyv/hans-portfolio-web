import { defineConfig } from 'astro/config';
import { siteBase } from './scripts/site-base.ts';

export default defineConfig({
  output: 'static',
  scopedStyleStrategy: 'where',
  base: siteBase(process.env.PORTFOLIO_BASE),
  site: 'https://yoruxyv.github.io',
  build: { inlineStylesheets: 'never' },
});
