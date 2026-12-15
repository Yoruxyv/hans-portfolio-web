// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

/**
 * Publish JSON through an exclusive temporary file beside the destination.
 * @param destination - Path in an existing directory on the same filesystem.
 * @throws On serialization or filesystem failure. Cleanup runs even if rename fails.
 */
export async function publishJson(destination: string, value: unknown) {
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, {
      flag: 'wx',
    });
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
}
