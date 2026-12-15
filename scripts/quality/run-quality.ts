// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { spawnSync } from 'node:child_process';
import { releaseBase } from '@/seo/site';

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run this command with npm run quality.');

const checks = spawnSync(process.execPath, [npmCli, 'run', 'quality:checks'], {
  env: {
    ...process.env,
    PORTFOLIO_BASE: releaseBase(),
    PORTFOLIO_INDEXING_AT_EDGE: '1',
  },
  stdio: 'inherit',
});
if (checks.error) throw checks.error;
process.exitCode = checks.status ?? (checks.signal === 'SIGINT' ? 130 : 1);
