# Verification and release

## Local verification

```sh
npm ci
npx playwright install chromium firefox webkit
npm run quality
```

On Linux, use Playwright’s `--with-deps` option if the browsers need system libraries. Lighthouse uses installed Chrome or `CHROME_PATH`. Set `PORTFOLIO_CHROME` to select a Chromium executable for the ordinary browser suite. The quality command uses the canonical homepage path by default, which is `/hans-portfolio-web/` for GitHub Pages. When running Playwright or Lighthouse separately, set `PORTFOLIO_BASE` to the built site's path.

Run `npm run content:check` when editing portfolio content and `npm run typecheck` for Astro and TypeScript configuration changes. In VS Code, use the recommended Astro extension and select **TypeScript: Select TypeScript Version → Use Workspace Version**.

| Check                                  | What it establishes                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format:check`, `imports:check`        | Prettier formatting and canonical authored module resolution. Inspect proposed changes with `imports:preview`, or apply them with `imports:fix`.                                                                                                                                                                                        |
| `boundaries:check`                     | Dependency Cruiser and the phase-aware Astro import checker reject cycles, unauthorized runtime dependencies and transitive ownership violations.                                                                                                                                                                                       |
| `lint`, `style`, `typecheck`           | Strict type-aware ESLint with SonarJS, zero warnings, Stylelint and Astro strictest TypeScript.                                                                                                                                                                                                                                         |
| `test`                                 | Vitest tests snapshot validation, acquisition and failure paths, domain calculations, import normalization and quality contracts. [Coverage configuration](../vitest.config.ts) measures the specified contribution, evidence and GitHub acquisition modules. Read `coverage/coverage-summary.json` for the measured files and results. |
| `build`, `links:check`, `assets:check` | Static generation, local target and anchor resolution, integrity and shipped-byte budgets. Asset limits live in [the checker](../scripts/media/check-assets.ts).                                                                                                                                                                        |
| `test:e2e`                             | Chromium feature, dialog, artwork, axe and lifecycle checks, plus Firefox and WebKit compatibility tests.                                                                                                                                                                                                                               |
| `lighthouse:check`                     | A warm-up followed by five measured audits on each desktop and mobile profile. Performance must average at least 95 per profile, and each measured score in Performance, Accessibility, Best Practices and SEO must be at least 90. [Scoring contract](../scripts/quality/lighthouse-budget.ts)                                         |

The visual suite uses the frozen contribution fixture, bundled avatar, pinned Linux image and lockfile Chromium. Compare with `npm run test:visual` in that environment. For a screenshot failure, inspect the expected, actual and diff images first. Use explicit design review for baseline updates. [Visual reproduction instructions](../tests/visual/README.md)

Lighthouse saves all reports to `.quality/lighthouse/`. Inspect the HTML fingerprint, Lighthouse versions, browser benchmark index, LCP and Total Blocking Time when a score shifts. Use a controlled build comparison and preserve every measurement. The CLI can replay the same harness over an already-built directory with `npm run lighthouse:check -- --baseline DIRECTORY`.

## Windows Astro compiler file lock

If Windows reports `EPERM` for a file under `node_modules/@astrojs/compiler` during install or verification, stop the dev server, preview and test commands for this checkout with `Ctrl+C`. Close this workspace in VS Code to release its Astro and TypeScript language servers. If the error persists, use Resource Monitor’s **CPU → Associated Handles** search with the filename from the error to identify the owner, then exit that specific process normally.

From PowerShell in the repository root, reinstall from the lockfile and verify Astro before opening the workspace again.

```powershell
npm ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency install failed.' }
npm run typecheck
```

If a handle still cannot be released, save your work and restart Windows before retrying. Keep `package-lock.json`, local settings, credentials and generated live snapshots in place throughout recovery.

## Hosted checks and maintenance

[Quality](../.github/workflows/quality.yml) runs the static and security verification, pinned screenshots and authenticated live reconciliation and Lighthouse audits on eligible maintainer-owned PRs. The aggregate `Quality gate` requires each mandatory job and permits live verification to skip only when its PR is ineligible. [Security](../.github/workflows/security.yml) includes dependency, secret and CodeQL checks. [CodeScene configuration](../.codescene) expresses code-health and test-file policies. Review the current PR results and live required status contexts before merging.

[External Links](../.github/workflows/links.yml) uses [Lychee](https://github.com/lycheeverse/lychee) to verify new HTTPS destinations against the pull request merge base. Changes that can affect rendering also check links from the existing verification build. The 04:37 UTC daily check uses a successful production build for the checked revision when its contribution, profile and activity observations are still fresh. If that inventory is missing or stale, the job reports partial coverage and checks the authored audit sources. The Monday schedule and manual dispatch check the README, guides, built HTML and provenance. Confirmed 404 and 410 responses fail the link job. Rate limits, server errors and timeouts are reported as inconclusive after a bounded retry. Comprehensive audits fail on unresolved results.

Before launch, the job checks the current GitHub Pages setting. While Pages is disabled, it reports the configured Pages homepage and its `social-card.jpg` as pre-launch targets and verifies the corresponding non-empty, exact-case files `dist/index.html` and `dist/social-card.jpg`. A missing file fails the link job. When the build inventory is unavailable, the report identifies the local check as unavailable. Other destinations on the same host still go to Lychee. The two URLs return to public HTTP checks when Pages is enabled or its status cannot be read. Remove the exact-URL pre-launch mapping in [the link checker](../scripts/quality/external-links.ts) as part of launching on any host.

[Dependabot](../.github/dependabot.yml) groups routine npm and Actions patch and minor updates monthly. Automatic rebasing is disabled. Review the exact Node 24 pin in `.nvmrc` during that maintenance cycle and update it promptly for Node security releases. Change `.nvmrc`, `engines.node` and `@types/node` together for a new Node major. Independent dependency security updates depend on the repository’s live alerts and automatic security update settings.

[PR labels](../.github/workflows/pr-labeler.yml) reconciles the managed colors and descriptions in place. Use its default-branch manual dispatch to apply a metadata-only update to the repository label catalog.

## GitHub Pages release procedure

Pages is disabled. Production verification still builds, reconciles and audits the authenticated artifact. The publish job requires successful verification and a positive repository Pages status. A separately approved release uses the existing [Deploy portfolio workflow](../.github/workflows/pages.yml) and the `/hans-portfolio-web/` project path.

1. Verify the exact intended `main` commit from a clean checkout. Run the complete quality and visual gates and an authenticated live refresh and build. Check the generated artifact with the project subpath, and retain the accepted output and its commit identity.
2. With publication approval, set the Pages build source to GitHub Actions and verify the `github-pages` environment allows the default branch. Keep merge protections and the existing quality checks active.
3. Run **Deploy portfolio** on the default branch. Verify the successful deploy’s commit, rendered URL, local images, navigation, mobile and accessibility behavior, and observed snapshot dates.
4. For recovery, verify the failed job and preserve its reports. If a deployed change needs rollback, open and validate a revert PR, then run the workflow from the reverting default-branch commit. Recheck the served asset paths and snapshot timestamps. Retain the last accepted artifact and deployment link so the rollback can be verified.

The daily workflow runs at 03:23 UTC, or 10:23 Jakarta time. The default-branch manual trigger supports recovery when a scheduled run is delayed or inactive.
