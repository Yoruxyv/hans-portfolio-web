// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import lighthouse, { desktopConfig } from 'lighthouse';
import { launch } from 'chrome-launcher';
import { auditCount, evaluateAudits, profiles } from './lighthouse-budget';
import { startServer } from '../build/static-server';

const baseline = process.argv[2] === '--baseline';
const directory = new URL(
  baseline ? '../../.quality/v14-lighthouse/' : '../../.quality/lighthouse/',
  import.meta.url,
);
const server = await startServer(
  baseline ? (process.argv[3] ?? '') : 'dist',
  0,
  process.env.PORTFOLIO_BASE,
);
let chrome: Awaited<ReturnType<typeof launch>> | undefined;

try {
  await mkdir(directory, { recursive: true });
  chrome = await launch({
    chromeFlags: [
      '--headless',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--enable-unsafe-swiftshader',
    ],
  });
  const flags = {
    port: chrome.port,
    logLevel: 'error' as const,
    output: 'json' as const,
    onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
  };
  const html = await (await fetch(server.url)).arrayBuffer();
  const identity = createHash('sha256').update(Buffer.from(html)).digest('hex');
  let passed = true;
  for (const profile of profiles) {
    const configuration = profile === 'desktop' ? desktopConfig : undefined;
    // Warm each emulation profile once. Keep its report alongside the five measured runs.
    const warmup = await lighthouse(server.url, flags, configuration);
    if (!warmup || warmup.lhr.runtimeError)
      throw new Error(`${profile} warm-up failed.`);
    await writeFile(
      new URL(`${profile}-warmup.json`, directory),
      JSON.stringify(warmup.lhr),
    );
    const started = Date.now();
    const reports = [];
    for (let index = 1; index <= auditCount; index++) {
      const result = await lighthouse(server.url, flags, configuration);
      if (!result) throw new Error(`${profile} audit ${index} returned no report.`);
      await writeFile(
        new URL(`${profile}-${index}.json`, directory),
        JSON.stringify(result.lhr),
      );
      reports.push(result.lhr);
    }
    const decision = evaluateAudits(reports, profile, server.url, started);
    passed &&= decision.passed;
    await writeFile(
      new URL(`${profile}-summary.json`, directory),
      JSON.stringify(
        {
          buildHtmlSha256: identity,
          url: server.url,
          started,
          versions: reports.map(({ lighthouseVersion, userAgent }) => ({
            lighthouseVersion,
            userAgent,
          })),
          settings: reports.map((report) => report.configSettings),
          scores: decision,
        },
        null,
        2,
      ),
    );
    console.log(profile, decision);
  }
  if (!passed) process.exitCode = 1;
} finally {
  try {
    chrome?.kill();
  } finally {
    await server.close();
  }
}
