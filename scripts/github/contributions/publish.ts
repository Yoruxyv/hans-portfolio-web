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
