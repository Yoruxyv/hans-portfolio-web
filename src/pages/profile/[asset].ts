// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { APIRoute } from 'astro';
import { avatarBytes, loadProfile } from '@/profile/load';

const snapshot = await loadProfile(process.env.PORTFOLIO_REQUIRE_LIVE === '1');

/** Emit a digest-named avatar only for a live build. Fixture builds use bundled media. */
export function getStaticPaths() {
  return snapshot ? [{ params: { asset: snapshot.avatar.sha256 + '.webp' } }] : [];
}

export const GET: APIRoute = ({ params }) => {
  if (!snapshot || params.asset !== snapshot.avatar.sha256 + '.webp')
    throw new Error('Generated avatar does not match the GitHub snapshot.');
  return new Response(Uint8Array.from(avatarBytes(snapshot.avatar)), {
    headers: { 'content-type': 'image/webp' },
  });
};
