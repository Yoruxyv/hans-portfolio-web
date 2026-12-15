// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { byId } from '@/shared/by-id';

// Stable v1 slots. 0 = absent, 1 = unread, 2 = read.
// Slots 14 and 15 are the accepted pet count and a four-bit journey mask.
// 0 Star, 1 Koi, 2 Bell, 3 Cat, 4 Train, 5 Nebula, 6 Swallow, 7 Answer,
// 8–13 travellers in their original order. Do not reorder these slots.
type Page = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
const key = 'hans-valerie:atlas:v1';
export let fallback: string | undefined;

/** Return validated v1 progress or an empty record if storage is unreadable. */
export function progress() {
  try {
    const data = fallback ?? localStorage.getItem(key);
    if (data && /^[012]{14}[0-3][\da-f]$/.test(data)) return data;
  } catch {
    fallback = '';
  }
  return '0000000000000000';
}

/** Reflect unread pages on the belfry without changing their read state. */
export function refresh() {
  byId('belfry')?.toggleAttribute('data-unread', progress().slice(0, 14).includes('1'));
}

/**
 * Store a complete v1 record or omit data to reset. Refresh the belfry even
 * when storage fails and progress is limited to this document.
 */
export function write(data?: string) {
  try {
    if (!data) {
      localStorage.removeItem(key);
      fallback = undefined;
    } else if (fallback === undefined) localStorage.setItem(key, data);
    else fallback = data;
  } catch {
    fallback = data ?? '';
  }
  refresh();
}

/** Mark a stable zero-based Atlas slot unread once. Never downgrade a read page. */
export function remember(page: Page) {
  const before = progress();
  if (before[page] !== '0') return;
  // Ignore the partial pet count and train mask when detecting the first memory.
  if (/^0{14}/.test(before)) byId('belfry')?.classList.add('first');
  write(before.slice(0, page) + '1' + before.slice(page + 1));
}
