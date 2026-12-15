// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { Snapshot } from '@/contributions/model';
import { publishJson } from '../publish';

/** Publish only after a complete GitHub refresh. */
export async function publishSnapshot(
  destination: string,
  refresh: () => Promise<Snapshot>,
) {
  const snapshot = await refresh();
  if (snapshot.source !== 'github')
    throw new Error('A GitHub refresh is required for publication.');
  await publishJson(destination, snapshot);
  return snapshot;
}
