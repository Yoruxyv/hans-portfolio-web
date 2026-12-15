// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';

let directory: string;
let npmCli: string;

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), 'portfolio-dev-live-'));
  npmCli = join(directory, 'npm.mjs');
  writeFileSync(
    npmCli,
    `import assert from 'node:assert/strict';
const [command, script, ...args] = process.argv.slice(2);
assert.equal(command, 'run');
if (script === 'sync') {
  assert.equal(process.env.GH_TOKEN, 'local-test-value');
  console.log('synchronized');
  process.exitCode = Number(process.env.TEST_SYNC_STATUS ?? 0);
} else {
  assert.equal(script, 'dev');
  assert.equal(process.env.PORTFOLIO_REQUIRE_LIVE, '1');
  assert.equal(Object.keys(process.env).some(key => /^(GH|GITHUB)_TOKEN$/i.test(key)), false);
  assert.deepEqual(args, ['--', '--port', '4325']);
  console.log('preview started');
}
`,
  );
});

afterAll(() => {
  rmSync(npmCli, { force: true });
  rmdirSync(directory);
});

function run(env: NodeJS.ProcessEnv = {}) {
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^npm_execpath$/i.test(key)),
  );
  const entry = fileURLToPath(
    new URL('../../../scripts/build/dev-live.ts', import.meta.url),
  );
  return spawnSync(
    process.execPath,
    ['--import', import.meta.resolve('tsx'), entry, '--port', '4325'],
    {
      cwd: directory,
      env: {
        ...inherited,
        GH_TOKEN: 'local-test-value',
        GITHUB_TOKEN: 'other-test-value',
        npm_execpath: npmCli,
        ...env,
      },
      encoding: 'utf8',
      timeout: 5_000,
    },
  );
}

it('syncs with auth before starting the live server without either credential', () => {
  const result = run();
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout.trim().split(/\r?\n/)).toEqual([
    'synchronized',
    'preview started',
  ]);
});

it('propagates sync failure without starting the live server', () => {
  const result = run({ TEST_SYNC_STATUS: '7' });
  expect(result.status, result.stderr).toBe(7);
  expect(result.stdout.trim()).toBe('synchronized');
});

it('provides auth guidance when the environment and CLI cannot supply a token', () => {
  const result = run({ GH_TOKEN: '', GITHUB_TOKEN: '', PATH: '' });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('gh auth login');
  expect(result.stdout).toBe('');
});
