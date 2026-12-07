import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import historical from './historical.json';
import { orderRepositories, snapshotSchema } from './model';

export async function loadSnapshot(
  requireLive: boolean,
  readLive = async () => readFile(resolve('src/contributions/live.json'), 'utf8'),
) {
  const raw: unknown = requireLive ? JSON.parse(await readLive()) : historical;
  const snapshot = snapshotSchema.parse(raw);
  if (requireLive && snapshot.source !== 'github') {
    throw new Error('Production requires a reconciled GitHub snapshot.');
  }
  return { ...snapshot, repositories: orderRepositories(snapshot.repositories) };
}
