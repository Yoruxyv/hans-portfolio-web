// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import type { ActivitySnapshot } from '@/activity/model';
import { githubAccount } from '@/profile/identity';

/** Synthetic inputs only. Keep the clock and everything outside the feed constant. */
export function activityFixture(
  variant: 'empty' | 'short' | 'maximum',
  observedAt: string,
): ActivitySnapshot {
  const items = [];
  for (let i = 0; i < 4 && variant !== 'empty'; i++) {
    // Distinct, poorly compressible names and three-byte characters. Include
    // escaped markup and a scope, which the timeline also prints as metadata.
    const bytes = createHash('shake256', { outputLength: 400 })
      .update(`activity-budget-${i}`)
      .digest();
    const name = bytes.toString('base64url').slice(0, 100);
    const text = Array.from({ length: 149 }, (_, j) =>
      String.fromCharCode(0x4e00 + (bytes.readUInt16BE(100 + j * 2) % 20992)),
    ).join('');
    items.push({
      repositoryId: 1000 + i,
      personal: {
        ownerId: githubAccount.id,
        name: variant === 'short' ? `p${i}` : name,
      },
      number: 123456789 + i,
      title:
        variant === 'short'
          ? 'fix(a)!: b'
          : `fix(${text.slice(0, 40)})!: <&>${text.slice(40)}`,
      mergedAt: new Date(Date.parse(observedAt) - (i + 1) * 7 * 86400000).toISOString(),
    });
  }
  return { version: 1, observedAt, items };
}
