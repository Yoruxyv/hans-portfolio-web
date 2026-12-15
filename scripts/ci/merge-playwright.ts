// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

const identity = z.object({ id: z.string().min(1), title: z.array(z.string()).min(3) });
const inventory = z.object({
  shard: z.null(),
  status: z.literal('passed'),
  tests: z.array(identity).min(1),
});
const report = z.object({
  shard: z.enum(['chromium', 'compatibility']),
  status: z.literal('passed'),
  tests: z
    .array(
      identity.extend({
        attempts: z.literal(1),
        status: z.enum(['passed', 'skipped']),
        duration: z.number().nonnegative(),
      }),
    )
    .min(1),
});

/**
 * Match unfiltered discovery to both browser groups from the same revision.
 * @returns Results annotated with the reporting shard, including recorded skips.
 * @throws For invalid reports, repeated attempts, misassigned projects or
 * any missing, duplicate or mismatched ID and title pair.
 */
export function mergePlaywright(discovery: unknown, reports: unknown[]) {
  const expected = inventory.parse(discovery).tests;
  const remaining = new Map(expected.map((test) => [test.id, test.title]));
  if (remaining.size !== expected.length) throw new Error('Duplicate discovered test');
  const groups = new Set(report.shape.shard.options);
  const tests = reports.flatMap((input) => {
    const { shard, tests } = report.parse(input);
    if (!groups.delete(shard)) throw new Error('Unexpected Playwright shard');
    for (const test of tests) {
      const project = test.title[0];
      if (
        shard === 'chromium'
          ? project !== 'chromium'
          : project !== 'firefox' && project !== 'webkit'
      )
        throw new Error('Misassigned browser project');
      const title = remaining.get(test.id);
      if (!title) throw new Error('Duplicate or unknown test');
      if (JSON.stringify(title) !== JSON.stringify(test.title))
        throw new Error('Mismatched test identity');
      remaining.delete(test.id);
    }
    return tests.map((test) => ({ ...test, shard }));
  });
  if (groups.size) throw new Error('Missing Playwright shard');
  if (remaining.size) throw new Error('Missing Playwright results');
  return tests;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
  const tests = mergePlaywright(
    read('playwright-inventory.json'),
    process.argv.slice(2).map(read),
  );
  const skipped = tests.filter((test) => test.status === 'skipped').length;
  console.log(
    `Playwright: ${tests.length - skipped} passed, ${skipped} skipped, ${tests.length} discovered`,
  );
  writeFileSync('playwright-results.json', JSON.stringify(tests, null, 2));
}
