import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { freshObservation } from '@/shared/freshness';
import historical from './historical.json';
import { orderRepositories, snapshotSchema } from './model';

export async function loadSnapshot(
  requireLive: boolean,
  readLive = async () => readFile(resolve('src/contributions/live.json'), 'utf8'),
  now = Date.now(),
) {
  const raw: unknown = requireLive ? JSON.parse(await readLive()) : historical;
  const snapshot = snapshotSchema.parse(raw);
  if (requireLive && snapshot.source !== 'github') {
    throw new Error('Production requires a reconciled GitHub snapshot.');
  }
  if (snapshot.source === 'github' && !freshObservation(snapshot.observedAt, now))
    throw new Error(
      'The GitHub contribution snapshot is stale or future-dated. Refresh before building.',
    );
  return { ...snapshot, repositories: orderRepositories(snapshot.repositories) };
}
