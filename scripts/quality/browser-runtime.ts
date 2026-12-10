import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cli = 'node_modules/@playwright/test/cli.js';
  const browsers = ['chromium', 'firefox', 'webkit'];
  let installed = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = spawnSync(process.execPath, [cli, 'install-deps', ...browsers], {
      encoding: 'utf8',
      timeout: 180_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    const output = result.stdout + result.stderr;
    process.stdout.write(output);
    if (result.error) throw result.error;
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
  const result = spawnSync(
    process.execPath,
    [cli, 'install', '--only-shell', ...browsers],
    {
      stdio: 'inherit',
      timeout: 180_000,
    },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
