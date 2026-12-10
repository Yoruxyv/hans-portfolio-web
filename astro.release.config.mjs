import { defineConfig } from 'astro/config';
import config from './astro.config.mjs';
import { siteBase } from './scripts/build/site-base.ts';
import { releaseBase } from '@/seo/site.ts';

export default defineConfig({
  ...config,
  base: siteBase(releaseBase()),
});
