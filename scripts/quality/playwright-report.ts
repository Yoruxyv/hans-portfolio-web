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
  private shard?: FullConfig['shard'];

  onBegin(config: FullConfig, suite: Suite) {
    this.suite = suite;
    this.shard = config.shard;
  }

  onEnd(result: FullResult) {
    if (!this.suite) throw new Error('Missing Playwright suite');
    const tests = this.suite.allTests().map((test) => ({
      id: test.id,
      title: test.titlePath().slice(1),
      status: test.results[0]?.status,
      duration: test.results[0]?.duration,
      attempts: test.results.length,
    }));
    writeFileSync(
      `playwright-${this.shard?.current ?? 'inventory'}.json`,
      JSON.stringify({ shard: this.shard, status: result.status, tests }),
    );
  }
}
