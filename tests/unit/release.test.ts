import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';

const step = z.object({ run: z.string().optional() });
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

it('uses the pinned browser runtime and installs dependencies on Playwright version changes', async () => {
  const { site } = z
    .object({
      jobs: z.object({
        site: z.object({
          container: z.object({ image: z.string() }),
          steps: z.array(step.extend({ name: z.string().optional() })),
        }),
      }),
    })
    .parse(await workflow('verify')).jobs;
  const browser = site.steps.find(
    ({ name }) => name === 'Prepare browser runtime',
  )?.run;

  expect(site.container.image).toMatch(
    /^mcr\.microsoft\.com\/playwright@sha256:[a-f0-9]{64}$/,
  );
  expect(browser).toContain('require("@playwright/test/package.json").version');
  expect(browser).toMatch(
    /if \[\[ "\$version" != \d+\.\d+\.\d+ \]\]; then\s+npx --no-install playwright install --with-deps chromium firefox webkit\s+fi/,
  );
  expect(browser).toContain('test -x "$chrome"');
  expect(site.steps.some(({ run }) => run === 'npm run quality')).toBe(true);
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
