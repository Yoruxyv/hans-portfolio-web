// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { portfolioPreviewPort } from './site-base';
import { startServer } from './static-server';

const server = await startServer(
  'dist',
  portfolioPreviewPort,
  process.env.PORTFOLIO_BASE,
);
console.log(`Serving static files at ${server.url}`);
