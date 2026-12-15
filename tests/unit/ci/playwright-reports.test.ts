// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import { mergePlaywright } from '../../../scripts/ci/merge-playwright';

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

it('requires exact current IDs and nested paths even with matching leaf names', () => {
  const nested = ['chromium', 'sky/village/example.spec.ts', 'touch', 'opens'];
  const other = ['chromium', 'portfolio/example.spec.ts', 'touch', 'opens'];
  const tests = [nested, other].map((title, index) => ({
    ...first.tests[0],
    id: 'new-' + String(index),
    title,
  }));
  const discovery = { ...inventory, tests: [...tests, ...last.tests] };
  const merge = (rows: unknown[]) =>
    mergePlaywright(discovery, [{ ...first, tests: rows }, last]);
  expect(merge(tests)).toHaveLength(3);
  expect(() => merge([{ ...tests[0], id: 'old' }, tests[1]])).toThrow('unknown');
  expect(() => merge([{ ...tests[0], title: other }, tests[1]])).toThrow('Mismatched');
  expect(() => merge([tests[0]])).toThrow('Missing');
  expect(() => merge([tests[0], tests[0]])).toThrow('Duplicate');
  expect(() =>
    mergePlaywright(discovery, [
      { ...first, tests: [tests[0]] },
      { ...last, tests: [...last.tests, tests[1]] },
    ]),
  ).toThrow('Misassigned');
});
