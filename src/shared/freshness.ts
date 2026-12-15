// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const refreshWindowMs = 36 * 60 * 60 * 1_000;
const clockSkewMs = 5 * 60 * 1_000;

/**
 * Compare a parseable observation timestamp with now in epoch milliseconds.
 * Accept up to 36 hours old or five minutes ahead, inclusive. Invalid dates fail.
 */
export function freshObservation(observedAt: string, now: number) {
  const age = now - Date.parse(observedAt);
  return age >= -clockSkewMs && age <= refreshWindowMs;
}
