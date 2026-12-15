// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { isolateMicrosoftAptSource } from './browser-apt.ts';

const engines = ['chromium', 'firefox', 'webkit'];
export const dependencyArgs = ['install-deps', ...engines];
export const browserArgs = ['install', '--only-shell', ...engines];

/** Decide whether captured package-manager output warrants a provisioning retry. */
export function transientAptFailure(output: string) {
  return (
    !/Unable to locate package|no installation candidate|unmet dependencies|NO_PUBKEY|Hash Sum mismatch/i.test(
      output,
    ) &&
    /Temporary failure resolving|Connection timed out|Connection reset by peer|\b(?:429|502|503|504)\b.*\[IP:/i.test(
      output,
    )
  );
}

/**
 * Select dependency and browser arguments for a CI group. Omission selects all engines.
 */
export function provisioningArgs(group?: string) {
  if (!group) return { dependencies: dependencyArgs, browsers: browserArgs };
  if (group !== 'chromium' && group !== 'compatibility')
    throw new Error('Unknown browser group');
  const selected = group === 'chromium' ? ['chromium'] : ['firefox', 'webkit'];
  return {
    dependencies: ['install-deps', ...selected],
    browsers: ['install', '--only-shell', ...selected],
  };
}

async function installSystemDependencies(cli: string, args: string[]) {
  let installed = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = spawnSync(process.execPath, [cli, ...args], {
      encoding: 'utf8',
      timeout: 180_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    const output = result.stdout + result.stderr;
    if (result.error) throw result.error;
    await new Promise<void>((resolve, reject) => {
      process.stdout.write(output, (error) => {
        if (error) reject(error);
        else resolve();
      });
    });
    if (result.status === 0) {
      installed = true;
      break;
    }
    if (attempt > 0 || !transientAptFailure(output)) break;
    console.warn('Retrying APT once after a transient mirror error.');
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  if (!installed) {
    spawnSync('apt-cache', ['policy'], { stdio: 'inherit' });
    throw new Error('Playwright system dependency installation failed.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cli = 'node_modules/@playwright/test/cli.js';
  const { dependencies, browsers } = provisioningArgs(
    process.env.PORTFOLIO_BROWSER_GROUP,
  );
  const install = () => installSystemDependencies(cli, dependencies);
  if (process.env.PORTFOLIO_ISOLATE_MICROSOFT_APT === '1')
    await isolateMicrosoftAptSource(install);
  else await install();

  const result = spawnSync(process.execPath, [cli, ...browsers], {
    stdio: 'inherit',
    timeout: 180_000,
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
