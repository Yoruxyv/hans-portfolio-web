// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { spawnSync } from 'node:child_process';

function githubToken() {
  const token = process.env.GH_TOKEN?.trim();
  if (token) return token;

  const auth = spawnSync('gh', ['auth', 'token', '--hostname', 'github.com'], {
    encoding: 'utf8',
    env: { ...process.env, GH_PROMPT_DISABLED: '1' },
    timeout: 10_000,
  });
  return auth.status === 0 ? auth.stdout.trim() : undefined;
}

function run() {
  const npmCli = process.env.npm_execpath;
  if (!npmCli) {
    console.error('Run this command with npm run dev:live.');
    return 1;
  }

  const token = githubToken();
  if (!token) {
    console.error('Live preview needs GH_TOKEN or a GitHub CLI login (gh auth login).');
    return 1;
  }

  const sync = spawnSync(process.execPath, [npmCli, 'run', 'sync'], {
    env: { ...process.env, GH_TOKEN: token },
    stdio: 'inherit',
  });
  if (sync.status !== 0) return exitCode(sync);

  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(GH|GITHUB)_TOKEN$/i.test(key)),
  );
  env.PORTFOLIO_REQUIRE_LIVE = '1';
  const dev = spawnSync(
    process.execPath,
    [npmCli, 'run', 'dev', '--', ...process.argv.slice(2)],
    { env, stdio: 'inherit' },
  );
  return exitCode(dev);
}

function exitCode(result: ReturnType<typeof spawnSync>) {
  if (result.error) console.error('Could not start the npm command for live preview.');
  return result.status ?? (result.signal === 'SIGINT' ? 130 : 1);
}

process.exitCode = run();
