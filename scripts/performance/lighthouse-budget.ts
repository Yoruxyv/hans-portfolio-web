// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';

export const profiles = ['desktop', 'mobile'] as const;
export const auditCount = 5;
export const meanPerformanceMinimum = 95;
export const scoreMinimum = 90;
const score = z.number().min(0).max(1);
const category = z.object({ score });
const report = z.object({
  lighthouseVersion: z.string().min(1),
  userAgent: z.string().min(1),
  fetchTime: z.iso.datetime(),
  requestedUrl: z.url(),
  runtimeError: z.unknown().optional(),
  configSettings: z.object({
    formFactor: z.enum(profiles),
    screenEmulation: z.object({ mobile: z.boolean() }),
    throttlingMethod: z.string(),
  }),
  categories: z.object({
    performance: category,
    accessibility: category,
    'best-practices': category,
    seo: category,
  }),
});

/**
 * Validate five distinct raw Lighthouse reports for the requested profile and URL.
 * @param started - Earliest allowed fetch timestamp in epoch milliseconds.
 * @returns Category scores on a 0–100 scale, mean performance and a pass flag.
 * @throws For invalid evidence. A valid run below budget returns passed=false.
 */
export function evaluateAudits(
  raw: unknown[],
  profile: (typeof profiles)[number],
  url: string,
  started: number,
) {
  if (raw.length !== auditCount)
    throw new Error(`${profile}: expected ${auditCount} distinct audit reports.`);
  const times = new Set<string>();
  const rows = raw.map((value) => {
    const item = report.parse(value);
    if (
      item.runtimeError ||
      item.configSettings.formFactor !== profile ||
      item.configSettings.screenEmulation.mobile !== (profile === 'mobile') ||
      item.requestedUrl !== url ||
      Date.parse(item.fetchTime) < started ||
      times.has(item.fetchTime)
    ) {
      throw new Error(
        `${profile}: invalid, stale, duplicated, or mismatched Lighthouse audit.`,
      );
    }
    times.add(item.fetchTime);
    return Object.values(item.categories).map((entry) => entry.score * 100);
  });
  const mean =
    rows.reduce((sum, [performance = 0]) => sum + performance, 0) / rows.length;
  const passed =
    rows.every((row) => row.every((value) => value >= scoreMinimum)) &&
    mean >= meanPerformanceMinimum;
  return { rows, mean, passed };
}
