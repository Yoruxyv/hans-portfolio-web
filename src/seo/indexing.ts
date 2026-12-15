// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export const releaseBuild = import.meta.env.PROD && import.meta.env.MODE === 'release';

const publicRelease =
  releaseBuild &&
  process.env.VERCEL_ENV !== 'preview' &&
  process.env.PORTFOLIO_VISUAL_CONTENT !== '1';

export const indexable = publicRelease && process.env.PORTFOLIO_ALLOW_INDEXING === '1';
export const indexingAtEdge =
  publicRelease && process.env.PORTFOLIO_INDEXING_AT_EDGE === '1';
