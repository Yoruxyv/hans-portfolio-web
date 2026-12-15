import { expect, it } from 'vitest';
import { mergePlaywright } from '../../scripts/quality/merge-playwright';

function shard(current: number) {
  return {
    status: 'passed',
    shard: current === 1 ? 'chromium' : 'compatibility',
    tests: [
      {
        id: String(current),
        title: [
          current === 1 ? 'chromium' : 'firefox',
          'example.spec.ts',
          `example ${current}`,
        ],
        attempts: 1,
        duration: 42,
        status: 'passed',
      },
    ],
  };
}
const first = shard(1);
const last = shard(2);
const inventory = {
  status: 'passed',
  shard: null,
  tests: [...first.tests, ...last.tests],
};

it('reconciles project-specific IDs and retains timings and runtime skips', () => {
  const skipped = { ...last, tests: [{ ...last.tests[0], status: 'skipped' }] };
  expect(mergePlaywright(inventory, [first, skipped])).toEqual([
    { ...first.tests[0], shard: first.shard },
    { ...skipped.tests[0], shard: last.shard },
  ]);
});

it('rejects incomplete, duplicate, unexpected and failed shard results', () => {
  const merge = (second: unknown) => mergePlaywright(inventory, [first, second]);
  expect(() => mergePlaywright(inventory, [first])).toThrow('shard');
  expect(() => merge(first)).toThrow('shard');
  expect(() => merge({ ...last, tests: first.tests })).toThrow('Misassigned');
  expect(() => merge({ ...last, tests: [...last.tests, ...last.tests] })).toThrow(
    'Duplicate',
  );
  expect(() => merge({ ...last, tests: shard(3).tests })).toThrow('unknown');
  expect(() => merge({ ...last, status: 'failed' })).toThrow();
  expect(() =>
    merge({
      ...last,
      tests: [{ ...last.tests[0], title: ['webkit', 'example.spec.ts', 'different'] }],
    }),
  ).toThrow('Mismatched');
  expect(mergePlaywright(inventory, [last, first])).toHaveLength(2);
  for (const changes of [
    { attempts: 0 },
    { attempts: 2 },
    { status: 'failed' },
    { status: 'timedOut' },
    { status: 'interrupted' },
  ])
    expect(() =>
      merge({ ...last, tests: [{ ...last.tests[0], ...changes }] }),
    ).toThrow();
  expect(() =>
    mergePlaywright({ ...inventory, tests: [...inventory.tests, ...shard(3).tests] }, [
      first,
      last,
    ]),
  ).toThrow('Missing');
});
