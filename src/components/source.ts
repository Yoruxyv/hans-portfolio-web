// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const repository = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';
const revision =
  process.env.PORTFOLIO_SOURCE_REVISION ?? process.env.VERCEL_GIT_COMMIT_SHA;
const pinned = revision && /^[a-f0-9]{40}$/.test(revision) ? revision : undefined;
export const source = pinned ? `${repository}/tree/${pinned}` : repository;
const docs = `${repository}/blob/${pinned ?? 'main'}/docs`;
export const license = docs + '/licensing.md';
