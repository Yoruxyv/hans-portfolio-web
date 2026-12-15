// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { writeFileSync } from 'node:fs';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
} from '@playwright/test/reporter';

/**
 * Write discovery or execution evidence keyed by project-specific Playwright IDs.
 * Keep traces, screenshots and error details on their originating runner.
 */
export default class InventoryReporter implements Reporter {
  private suite?: Suite;

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  onEnd(result: FullResult) {
    if (!this.suite) throw new Error('Missing Playwright suite');
    const shard = process.env.PORTFOLIO_BROWSER_GROUP ?? null;
    if (shard !== null && shard !== 'chromium' && shard !== 'compatibility')
      throw new Error('Unknown browser group');
    const tests = this.suite.allTests().map((test) => ({
      id: test.id,
      title: test.titlePath().slice(1),
      status: test.results[0]?.status,
      duration: test.results[0]?.duration,
      attempts: test.results.length,
    }));
    writeFileSync(
      `playwright-${shard ?? 'inventory'}.json`,
      JSON.stringify({ shard, status: result.status, tests }),
    );
  }
}
