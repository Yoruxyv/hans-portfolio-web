import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  base: process.env.PORTFOLIO_BASE ?? '/',
  site: 'https://yoruxyv.github.io',
  build: { inlineStylesheets: 'never' },
});
