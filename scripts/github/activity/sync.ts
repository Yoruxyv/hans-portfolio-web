// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { loadProfile } from '@/profile/load';
import { createClient, GitHubError } from '../client';
import { publishJson } from '../publish';
import { observeActivity } from './observe';

try {
  const profile = await loadProfile(true);
  if (!profile) throw new Error('A verified public profile is required.');
  const token = process.env.GH_TOKEN;
  const client = createClient(token ? { token } : {});
  const snapshot = await observeActivity(client, profile);
  await publishJson('src/activity/live.json', snapshot);
  console.log(`Verified ${snapshot.items.length} recent public project merges.`);
} catch (error) {
  console.error(
    error instanceof GitHubError
      ? error.message
      : 'The public activity refresh did not complete.',
  );
  process.exitCode = 1;
}
