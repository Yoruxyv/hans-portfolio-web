// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { defineConfig } from 'astro/config';
import config from './astro.config.mjs';
import { siteBase } from './scripts/build/site-base.ts';
import { releaseBase } from '@/seo/site.ts';

export default defineConfig({
  ...config,
  base: siteBase(releaseBase()),
});
