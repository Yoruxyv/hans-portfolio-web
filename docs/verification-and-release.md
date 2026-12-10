# Verification and release

## Local verification

```sh
npm ci
npx playwright install chromium firefox webkit
npm run quality
```

On Linux, use Playwright’s `--with-deps` option if the browsers need system libraries. Lighthouse uses installed Chrome or `CHROME_PATH`. Set `PORTFOLIO_CHROME` to select a Chromium executable for the ordinary browser suite. The quality command uses the canonical homepage path by default, which is `/hans-portfolio-web/` for GitHub Pages. When running Playwright or Lighthouse separately, set `PORTFOLIO_BASE` to the built site's path.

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

[External Links](../.github/workflows/links.yml) uses Lychee on the README, developer guides, built HTML and media provenance. For documentation edits, also verify the edited relative paths and any new external references. HTTP 404 and 410 call for source investigation. Retry transient timeouts and HTTP 429 or server errors before changing a citation.

[Dependabot](../.github/dependabot.yml) groups routine npm and Actions patch and minor updates monthly. Automatic rebasing is disabled. Review major upgrades independently. Update `.nvmrc`, `engines.node` and `@types/node` together for a new Node major. Independent security updates depend on the repository’s live alerts and automatic security update settings.

## GitHub Pages release procedure

Pages is disabled. Production verification still builds, reconciles and audits the authenticated artifact. The publish job requires successful verification and a positive repository Pages status. A separately approved release uses the existing [Deploy portfolio workflow](../.github/workflows/pages.yml) and the `/hans-portfolio-web/` project path.

1. Verify the exact intended `main` commit from a clean checkout. Run the complete quality and visual gates and an authenticated live refresh and build. Check the generated artifact with the project subpath, and retain the accepted output and its commit identity.
2. With publication approval, set the Pages build source to GitHub Actions and verify the `github-pages` environment allows the default branch. Keep merge protections and the existing quality checks active.
3. Run **Deploy portfolio** on the default branch. Verify the successful deploy’s commit, rendered URL, local images, navigation, mobile and accessibility behavior, and observed snapshot dates.
4. For recovery, verify the failed job and preserve its reports. If a deployed change needs rollback, open and validate a revert PR, then run the workflow from the reverting default-branch commit. Recheck the served asset paths and snapshot timestamps. Retain the last accepted artifact and deployment link so the rollback can be verified.

The daily workflow runs at 03:23 UTC, or 10:23 Jakarta time. The default-branch manual trigger supports recovery when a scheduled run is delayed or inactive.
