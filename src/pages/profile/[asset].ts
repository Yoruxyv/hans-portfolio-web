// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { APIRoute } from 'astro';
import { loadProfileWithAvatar } from '@/profile/load';

const profile = await loadProfileWithAvatar(process.env.PORTFOLIO_REQUIRE_LIVE === '1');
const asset = profile && profile.snapshot.avatar.sha256 + '.webp';

/** Emit a digest-named avatar only for a live build. Fixture builds use bundled media. */
export function getStaticPaths() {
  return asset ? [{ params: { asset } }] : [];
}

export const GET: APIRoute = ({ params }) => {
  if (!profile || params.asset !== asset)
    throw new Error('Generated avatar does not match the GitHub snapshot.');
  return new Response(Uint8Array.from(profile.bytes), {
    headers: { 'content-type': 'image/webp' },
  });
};
