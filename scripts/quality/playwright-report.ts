import { writeFileSync } from 'node:fs';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
} from '@playwright/test/reporter';

// Keep traces, screenshots and error details on their originating runner.
// The list run and real runs use the same project-specific Playwright IDs.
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
