// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { externalMergedPullQuery } from '@/contributions/model';
import { GitHubError, type Client } from '../client';
import { searchResult } from './schema';

const pageSize = 100;
const ceiling = 1000;
const dayMs = 86_400_000;
const epoch = Date.UTC(2008, 0, 1);
const date = (value: number) => new Date(value).toISOString().slice(0, 10);

function searchPath(filter: string, page: number): string {
  const query = new URLSearchParams({
    q: `${externalMergedPullQuery} is:public ${filter}`.trim(),
    sort: 'created',
    order: 'asc',
    page: String(page),
    per_page: String(pageSize),
  });
  return `/search/issues?${query}`;
}

/** Partition the archive by UTC creation day only when the external contribution query exceeds GitHub's ceiling. */
export async function discover(client: Client, now: Date) {
  async function page(filter: string, index: number) {
    const path = searchPath(filter, index);
    for (let attempt = 0; attempt < 2; attempt++) {
      const results = await client(path, searchResult, 'Search merged pulls');
      if (!results.incomplete_results) return results;
    }
    throw new GitHubError(
      'Search remained incomplete. Retry the refresh when GitHub search is healthy.',
    );
  }

  async function readRange(
    start: number,
    end: number,
    root = false,
  ): Promise<Awaited<ReturnType<typeof page>>['items']> {
    const filter = root ? '' : `created:${date(start)}..${date(end)}`;
    const first = await page(filter, 1);
    if (first.total_count > ceiling) {
      if (start === end)
        throw new GitHubError('Search exceeded 1,000 results in one UTC day.');
      const midpoint = start + Math.floor((end - start) / dayMs / 2) * dayMs;
      const left = await readRange(start, midpoint);
      const right = await readRange(midpoint + dayMs, end);
      return reconcile([...left, ...right], first.total_count);
    }

    const items = [...first.items];
    for (let index = 2; index <= Math.ceil(first.total_count / pageSize); index++) {
      const next = await page(filter, index);
      if (
        next.total_count !== first.total_count ||
        items.length !== (index - 1) * pageSize
      ) {
        throw new GitHubError(
          'Search pages changed during acquisition. Refresh again.',
        );
      }
      items.push(...next.items);
    }
    return reconcile(items, first.total_count);
  }

  const end = Math.floor(now.getTime() / dayMs) * dayMs;
  return readRange(epoch, end, true);
}

function reconcile<T extends { node_id: string }>(items: T[], total: number): T[] {
  const unique = new Map(items.map((item) => [item.node_id, item]));
  if (unique.size !== total || items.length !== total) {
    throw new GitHubError(
      'Search results did not reconcile with the reported total. Refresh again.',
    );
  }
  return [...unique.values()];
}
