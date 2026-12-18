# Development and verification recipes

Start with [setup](../../CONTRIBUTING.md) and the [PowerShell and Bash examples](content-and-sync.md#local-preview-commands). The [package scripts](../../package.json) are authoritative. Run `npm run` in the root to list them. The following names use `npm run NAME`.

The [historical regression register](regression-register.md) maps prior failures to their checks, records coverage limits and explains how to triage failing jobs.

## Choose the smallest useful loop

| Work                 | Commands and expected evidence                                                                                                                                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Copy or project card | `dev`, `content:check`, `content:schema -- --check`. Change the source definition before regenerating editor schemas with `content:schema`. Compare translated strings, placeholders and links in each route.                                                                               |
| GitHub records       | `dev:live` refreshes before serving. For static work use `sync`, or the narrower `sync:profile` and `sync:activity`. Reserve `languages:generate` for reviewed [registry upgrades](content-and-sync.md#language-registry-maintenance).                                                      |
| Source               | `format:check`, `imports:preview`, `imports:check`, `boundaries:check`, `lint`, `style`, `typecheck`, `test`. The aggregate `quality:source` also checks schemas. Both `format` and `imports:fix` write files. Review their diff.                                                           |
| Static delivery      | `quality:build` runs `build:release`, `links:check` and `assets:check` together. Keep dist and the ignored graph from that invocation together. Preview with `preview`.                                                                                                                     |
| Full local pass      | `quality` wraps `quality:checks` including source, release, `test:e2e` and `lighthouse:check`. Install [browser prerequisites](../operations/verification-and-release.md#local-verification) first. Run `test:visual` separately in the [pinned environment](../../tests/visual/README.md). |

## Add a regression case

For a pure function, put cases beside its owner under [unit](../../tests/unit). Exercise a valid input, rejection and a boundary that could silently change the result. For example, test that malformed progress cannot unlock a page. Run `npx --no-install vitest run tests/unit/sky/memories.test.ts`. Use synthetic data with a comment explaining the distinguishing property. Preserve frozen fixtures.

For a scene, extend its existing [browser spec](../../tests/e2e/sky/experiences). After a release build try `npm run test:e2e -- --project chromium sky/experiences/nursery-loading.spec.ts`. Intercept a specific resource, close during the delay, reopen and release the first response. Assert focus and contents of the second visit and check the request count. Use readiness signals instead of sleeping. Confirm discovery with `npm run test:e2e -- --list`, especially for the explicit compatibility selectors. Keep test titles meaningful for the [distributed report](../architecture/boundaries.md#verification-ownership).

## Check behavior after a refactor

- When splitting a validation pattern, preserve the anchors and flags on each branch. Test both an exact exception and a near match, such as `activity/model.ts` and `activity/model.extra.ts`. The [boundary](../../tests/unit/quality/boundaries.test.ts), [classification](../../tests/unit/github/classification.test.ts) and [fragment](../../tests/unit/performance/performance-report.test.ts) cases cover different decisions.
- For a drawing change, compare the same viewport, pixel ratio, seed and elapsed time on both revisions. Check stationary and moving frames, including the focus marker on the return path. For Wind, compare bell positions and button rectangles on both sides of the 0.8 width-to-height breakpoint. Run the [keyboard cases](../../tests/e2e/sky/experiences/wind.spec.ts) to check wrapping, Home and End.
- A deferred module can change the hashed import URLs in the startup bundle. Check compressed bytes even when decoded size is unchanged. Compare the complete owner total with the per-route costs, which include shared assets and only that route's localized data.

## Media and delivery failures

- Use [media:inspect](content-and-sync.md#preparing-a-screenshot) for a local screenshot with its rights record. For painting regeneration, [generate-artwork.py](../../scripts/media/generate-artwork.py) checks the canonical JPEG, ICC profile and exact Pillow and codec versions in [provenance](../../src/content/provenance.json). Resolve a version mismatch before regenerating. For depth contours follow the [renderer guide](../architecture/overview.md#runtime-and-artwork).
- For a budget regression compare `npx --no-install tsx scripts/performance/performance-report.ts dist` on the base and branch with matching mode, base path, data and toolchain. Trace changed eager imports first, then compare each locale's cold activation and reopen requests. An unchanged total can hide a new eager edge. Check the [caps and pixel accounting](../operations/verification-and-release.md#delivery-budgets) before changing an owner.
- For a template mismatch compare serialized HTML, locale data and whitespace against the same fixture. A comment outside Astro frontmatter can change output. Restore unintended changes and keep approval hashes intact. When graph digests disagree, rebuild locally from the same revision before investigating a missing asset.
- For a broken link distinguish built-site targets from Markdown. Check the exact case, encoded route brackets and heading slug in the linked file. Hosted external link checks have [their own workflow](../../.github/workflows/links.yml).
