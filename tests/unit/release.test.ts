import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import { browserArgs, dependencyArgs } from '../../scripts/quality/browser-runtime';

const step = z.object({
  run: z.string().optional(),
  env: z.record(z.string(), z.string()).optional(),
});
const workflow = async (name: string): Promise<unknown> =>
  parse(
    await readFile(
      new URL('../../.github/workflows/' + name + '.yml', import.meta.url),
      'utf8',
    ),
  );

it('requires authenticated Lighthouse and treats an eligible skipped verification as failure', async () => {
  const jobs = z.object({
    'live-sync': z.object({ if: z.string(), steps: z.array(step) }),
    'quality-gate': z.object({
      env: z.object({ REQUIRE_LIVE: z.string() }),
      steps: z.array(step),
    }),
  });
  const quality = z.object({ jobs }).parse(await workflow('quality')).jobs;
  expect(quality['quality-gate'].env.REQUIRE_LIVE.replace(/\s+/g, ' ')).toBe(
    '${{ ' + quality['live-sync'].if.replace(/\s+/g, ' ') + ' }}',
  );
  expect(
    quality['live-sync'].steps.some(({ run }) => run === 'npm run lighthouse:check'),
  ).toBe(true);
  const gate = quality['quality-gate'].steps.map(({ run }) => run).join('\n');
  expect(gate).toContain(
    'case "$REQUIRE_LIVE:$LIVE_SYNC" in\n  true:success|false:skipped) ;;',
  );
  expect(gate).toContain('    exit 1');
});

it('requires verified production and a positive current Pages status before publishing', async () => {
  const deploy = z.object({
    jobs: z.object({
      deploy: z.object({ if: z.string(), needs: z.array(z.string()) }),
    }),
  });
  const pages = deploy.parse(await workflow('pages')).jobs.deploy;
  expect(pages.needs).toEqual(['verify']);
  expect(pages.if).toBe(
    "needs.verify.result == 'success' && needs.verify.outputs.pages_enabled == 'true'",
  );

  const verification = z
    .object({
      jobs: z.object({
        site: z.object({
          outputs: z.object({ pages_enabled: z.string() }),
          steps: z.array(step),
        }),
      }),
    })
    .parse(await workflow('verify'));
  expect(verification.jobs.site.outputs.pages_enabled).toBe(
    '${{ steps.pages.outputs.enabled }}',
  );
  expect(verification.jobs.site.steps.map(({ run }) => run).join('\n')).toContain(
    'tsx scripts/build/check-live-build.ts',
  );
});

it('provisions all three headless browser engines and runs full static quality', async () => {
  const { site } = z
    .object({
      jobs: z.object({
        site: z.object({ 'runs-on': z.string(), steps: z.array(step) }),
      }),
    })
    .parse(await workflow('verify')).jobs;
  const commands = site.steps.flatMap(({ run }) => run ?? []);
  const install = commands.indexOf('npm ci');
  const provision = commands.indexOf('node scripts/quality/browser-runtime.ts');

  expect(site['runs-on']).toBe('ubuntu-24.04');
  expect(dependencyArgs).toEqual(['install-deps', 'chromium', 'firefox', 'webkit']);
  expect(browserArgs).toEqual([
    'install',
    '--only-shell',
    'chromium',
    'firefox',
    'webkit',
  ]);
  expect(install).toBeGreaterThanOrEqual(0);
  expect(provision).toBeGreaterThan(install);
  expect(
    site.steps
      .filter(({ env }) => env?.['PORTFOLIO_ISOLATE_MICROSOFT_APT'] === '1')
      .map(({ run }) => run),
  ).toEqual(['node scripts/quality/browser-runtime.ts']);
  const audio = commands.findIndex((run) => run.includes('--load=module-null-sink'));
  expect(audio).toBeGreaterThan(provision);
  expect(commands.indexOf('npm run quality')).toBeGreaterThan(provision);
  expect(commands.indexOf('npm run quality')).toBeGreaterThan(audio);
});

it('audits the complete lockfile and still runs the pinned security scanners', async () => {
  const { scans } = z
    .object({ jobs: z.object({ scans: z.object({ steps: z.array(step) }) }) })
    .parse(await workflow('security')).jobs;
  const commands = scans.steps.flatMap(({ run }) => run ?? []);

  expect(commands).toContain('npm audit --package-lock-only --audit-level=moderate');
  expect(commands).not.toContain('npm ci');
  expect(commands.join('\n')).toContain('sha256sum --check');
  expect(commands.join('\n')).toContain('gitleaks" git --redact');
});
