import { rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import type { Snapshot } from '@/contributions/model';

/** Publish only after a complete refresh. The rename stays on the destination filesystem. */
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
