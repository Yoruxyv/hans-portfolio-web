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
  shard: z.object({ current: z.int().positive(), total: z.int().positive() }),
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

export function mergePlaywright(discovery: unknown, reports: unknown[]) {
  const expected = inventory.parse(discovery).tests;
  const remaining = new Set(expected.map((test) => test.id));
  if (remaining.size !== expected.length) throw new Error('Duplicate discovered test');
  const tests = reports.flatMap((input, index) => {
    const { shard, tests } = report.parse(input);
    if (shard.current !== index + 1 || shard.total !== reports.length)
      throw new Error('Unexpected Playwright shard');
    for (const test of tests) {
      if (!remaining.delete(test.id)) throw new Error('Duplicate or unknown test');
    }
    return tests.map((test) => ({ ...test, shard: shard.current }));
  });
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
