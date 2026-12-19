# Verification and release

## Local verification

```sh
npm ci
npx playwright install chromium firefox webkit
npm run quality
```

On Linux, use Playwright’s `--with-deps` option if the browsers need system libraries. Lighthouse uses installed Chrome or `CHROME_PATH`. Set `PORTFOLIO_CHROME` to select a Chromium executable for the ordinary browser suite. The quality command uses the canonical root path `/` by default. When running Playwright or Lighthouse separately against a custom build, set `PORTFOLIO_BASE` to the built site's path.

Run `npm run content:check` when editing portfolio content and `npm run typecheck` for Astro and TypeScript configuration changes. In VS Code, use the recommended Astro extension and select **TypeScript: Select TypeScript Version → Use Workspace Version**.

| Check                                  | What it establishes                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `format:check`, `imports:check`        | Prettier formatting and canonical authored module resolution. Inspect proposed changes with `imports:preview`, or apply them with `imports:fix`.                                                                                                                                                                                           |
| `boundaries:check`                     | Dependency Cruiser and the phase-aware Astro import checker reject cycles, unauthorized runtime dependencies and transitive ownership violations.                                                                                                                                                                                          |
| `lint`, `style`, `typecheck`           | Strict type-aware ESLint with SonarJS, zero warnings, Stylelint and Astro strictest TypeScript.                                                                                                                                                                                                                                            |
| `test`                                 | Vitest tests snapshot validation, acquisition and failure paths, domain calculations, import normalization and quality contracts. [Coverage configuration](../../vitest.config.ts) measures the specified contribution, evidence and GitHub acquisition modules. Read `coverage/coverage-summary.json` for the measured files and results. |
| `build`, `links:check`, `assets:check` | Static generation, local target and anchor resolution, integrity and shipped-byte budgets. Asset limits live in [the checker](../../scripts/media/check-assets.ts).                                                                                                                                                                        |
| `test:e2e`                             | Chromium feature, dialog, artwork, axe and lifecycle checks, plus Firefox and WebKit compatibility tests.                                                                                                                                                                                                                                  |
| `lighthouse:check`                     | A warm-up followed by five measured audits on each desktop and mobile profile. Performance must average at least 95 per profile, and each measured score in Performance, Accessibility, Best Practices and SEO must be at least 90. [Scoring contract](../../scripts/performance/lighthouse-budget.ts)                                     |

The visual suite uses the frozen contribution fixture, bundled avatar, pinned Linux image and lockfile Chromium. Compare with `npm run test:visual` in that environment. For a screenshot failure, inspect the expected, actual and diff images first. Use explicit design review for baseline updates. [Visual reproduction instructions](../../tests/visual/README.md)

Lighthouse saves all reports to `.quality/lighthouse/`. Inspect the HTML fingerprint, Lighthouse versions, browser benchmark index, LCP and Total Blocking Time when a score shifts. Use a controlled build comparison and preserve every measurement. The CLI can replay the same harness over an already-built directory with `npm run lighthouse:check -- --baseline DIRECTORY`.

## Delivery budgets

Run `npm run build:release` and `npm run assets:check` in the same checkout with matching environment variables. Astro saves the client graph and build digests under ignored `.quality/`. Keep that directory out of uploads. The checker compares the build with the current files, the emitted imports, [approved ownership and limits](../../scripts/performance/performance-contract.ts) and serialized evidence templates. Inspect every locale's template changes before updating a digest. The visual fixture has separate locks.

All byte limits below are inclusive. Measure text per response using Brotli quality 11. Keep aggregate gzip totals visible. The localized HTML gzip cap remains 43,008 bytes.

| Cost                        | Combined | JavaScript |    CSS | HTML or data |
| --------------------------- | -------: | ---------: | -----: | -----------: |
| Initial text per locale     |   57,344 |     12,288 | 16,384 |       28,672 |
| First activation per locale |   16,384 |      5,120 |  3,072 |        8,192 |

The [activity measurements](#activity-content-allowance) account for the same 2,048 extra HTML bytes in both the HTML and combined initial text limits. Initial decoded JS and CSS must fit 34,816 and 81,920 bytes. The default limits for activation are 16,384 decoded JS bytes and 81,920 bytes including binary assets. Wind has a separate total transfer limit. Train has separate script limits. Both retain the 16,384-byte combined text limit. For each window, all three localized fragments, its script and style, and the shared runtime together must fit 32,768 compressed text bytes. Dependencies already charged at startup count once. The 100,000,000-byte Vercel limit includes configuration and all static files.

The page owns discovery buttons, accessible loading controls and integrity metadata. Keep the ordinary meteor independent. On explicit selection the loader starts the shared runtime, scene module, stylesheet and integrity-checked localized scene in parallel. It also starts the verified texture for Moonkeeper or Wind and the shared sound control for Train or Wind when needed. This gives four to six requests on a cold path. Both verified fetches use the same visit signal. The shared visit runtime owns mounting, visibility, resize and teardown. Vite's preload helper is redundant only while the client graph contains independently styled modules with no new static dependencies. Verify this condition and the helper ID on bundler upgrades.

Register a window in `VillageScenes.astro` and `scene-content.ts`, wire its literal dynamic import in `experience-loader.ts` and declare its owners in `performance-contract.ts`. The checker charges the runtime to each cold path. After the first selection, each new window requests three responses plus its texture if it has one. Wind and Train also load a shared sound control once. This control reads the mute preference without starting an audio context or fetching the mixer. Each selected window can retain a verified inert template, its module and its stylesheet for the document lifetime. Aborting a visit stops its listeners and animation loop, releases any canvas and removes the mounted copy after the close transition. Only an active Nursery flight can keep its definitions. The Visitor generates its static SVG room at build time. Its moving layer uses vector attributes and at most 80 short-lived trail particles.

Wind alone may transfer 272 KiB on cold visual activation, including the shared runtime and one verified WebP of up to 256 KiB. All text caps still apply. This one fingerprinted texture is accounted separately from the 1,360 KiB lazy image pool. The deployment inventory counts the actual file once. The 2240 × 2496 atlas contains six complete paintings, glass, clappers, paper and seasonal marks. Sakura needs no additional painting or detached canvas. Each visit owns a bitmap (22,364,160 bytes at four bytes per pixel), the visible stage (1,050,000 target pixels) and a 200 × 200 invitation seal. Dismissal closes the bitmap and shrinks both canvases. The compressed texture stays available for a later visit without retaining its decoded pixels.

Train draws the carriage and coast procedurally. Its first activation allows 11 KiB of Brotli JS and 26 KiB of decoded JS including the runtime and sound control. Train has no image downloads or decoded image cache. The window targets at most two million pixels at up to 2× density. It subtracts the paused backgrounds and ticket seal from the combined canvas allowance and adjusts when the backing stores change. Its visit owns up to three reusable coast surfaces, a rain layer, a reveal mask, a foreground strip at 31.5% height, a 173 × 173 grain pattern and a 216 × 216 seal. The renderer retains at most 640 samples per stroke. Closing releases pointer capture and shrinks the surfaces.

Train checks its two-millisecond drawing budget between stroke groups. Every fifth yield uses `scheduler.yield()` where available and keeps the timer fallback elsewhere. Each continuation rechecks the visit before painting.

Before releasing a completed Train scene, the renderer can save lossless PNG blobs of the initial coast, foreground and droplets for one glass size in this document. A matching reopen decodes each available sheet into a visit-owned canvas and immediately closes the temporary bitmap. Missing or failed sheets use the original drawing routines. See the [activation measurements](../engineering/experience-activation.md) and [E8-B report](../engineering/performance-engineering.md) for cache limits, frame pacing and first-use stalls.

Headless Linux Firefox needs an audio output for the playback tests. On a runner without a sound card, start PulseAudio with `pulseaudio --start --exit-idle-time=-1 --load=module-null-sink` before running Playwright. The virtual output lets the browser advance its own Web Audio clock.

Sound requires a gesture inside Wind or Train. The shared mixer and the selected window’s audio module together must fit 3,584 Brotli bytes and 8,192 decoded JS bytes. Both budgets count the same two shared recordings. The build stores each recording only once.

| Window                                     | Recordings | Combined | Per file                         | Maximum duration | Three cached stereo buffers |
| ------------------------------------------ | ---------: | -------: | -------------------------------- | ---------------: | --------------------------: |
| [Wind](../provenance/wind-recordings.md)   |          7 |  840 KiB | 160 KiB                          |             18 s |            10,368,000 bytes |
| [Train](../provenance/train-recordings.md) |          6 |  744 KiB | 160 KiB, except 164 KiB for tide |             20 s |            11,520,000 bytes |

A change of scene cancels old requests and discards queued work. After 125 ms only recordings used by the settled scene enter the queue. Decoding is serial at 24 kHz with at most two channels. A session retains verified compressed recordings and up to three decoded recordings in the cache. A decoder in flight, synthesized air, Wind reverb and fading sources use additional memory. Opening an invitation, muting, losing focus, hiding the document or closing the experience releases the session. A later gesture may need to load recordings again.

The listening cards contain song metadata, credits and direct links. Lyric quotations and translations remain private editorial material pending clearance and must stay out of public builds and previews.

Moonkeeper keeps the verified compressed WebP for the document lifetime. The 576 × 888 texture contains the two mountain skies, corona, discs and koi skins derived from the approved artwork. Each visit decodes a fresh bitmap, draws into a stage capped at 320,000 pixels and uses one detached 576 × 192 reflection canvas. The stars, solar filaments and shoreline are generated at build time. Closing cancels animation and pointer capture, closes the bitmap and shrinks both canvases to one pixel each. The motion model retains the koi’s position, heading, speed and tail phase when an eclipse returns mid-dive.

Run `npx --no-install tsx scripts/performance/performance-report.ts dist` to inspect the inventory with the build's `PORTFOLIO_BASE`. Run `npm run test:e2e -- performance/performance.spec.ts sky/experiences/nursery-loading.spec.ts sky/experiences/visitor.spec.ts sky/experiences/moonkeeper.spec.ts sky/experiences/wind.spec.ts sky/experiences/train.spec.ts` to check actual requests, retries and lifecycle. Expect zero unselected experience requests and zero new responses on same-document reopen. Inspect the module graph for delayed work beyond the observation window. Count paused canvases toward the 4 million mobile and 6 million desktop pixel limits. Measure offscreen surfaces and textures separately. Visible living art continues animating. Hidden and disposed scenes must stop.

### Activity content allowance

On 17 December 2026, release builds at `/` used the same profile, 41 contributions across 30 repositories and activity clock (04:02 UTC). The table gives Brotli quality 11 bytes per complete HTML response. Removing only the timeline section in memory produced identical remaining HTML across variants for each locale. The four short entries approximate the cost of the list structure and required fields. Comparing those with four maximum-length entries isolates variable text growth. Compression depends on the whole document.

| Locale             | Without section | Empty state | Four short | Four live | Four maximum-length | Maximum-length initial text |
| ------------------ | --------------: | ----------: | ---------: | --------: | ------------------: | --------------------------: |
| English            |          25,249 |      25,341 |     25,566 |    25,608 |              27,065 |                      55,724 |
| Indonesian         |          26,282 |      26,425 |     26,628 |    26,616 |              28,169 |                      56,828 |
| Simplified Chinese |          26,441 |      26,581 |     26,742 |    26,801 |              28,259 |                      56,918 |

The [bounded fixture](../../tests/fixtures/activity-budget.ts) uses four distinct [100-character repository names](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository), 160-character PR titles with multibyte text, scopes and HTML escaping, nine-digit PR numbers and four dates. Its largest page exceeded the previous 26,624-byte HTML cap by 1,635 bytes. Rounding that growth to 2 KiB leaves 413 bytes for variation. The combined cap rises from 55,296 by the same amount because it includes HTML. JS and CSS still have independent caps. The fixture stresses the accepted field lengths without claiming an upper bound on every compressed encoding or future archive size.

To repeat the comparison, use a disposable copy of the build inputs with fresh snapshots. Keep the original observation timestamp and render each `activityFixture(variant, observedAt)` as the copy’s activity snapshot. Run the live release build and asset check for each variant with identical environment settings. Keep synthetic data out of the working snapshots and deployment artifacts.

### Lower sky

The first scroll that exposes the lower sky loads one procedural drawing module. It has its own 20 KiB Brotli and 48 KiB decoded JS limits, with no separate media requests. The startup and village activation limits above still apply. The module shares the night sky’s frame clock, pause and disposal lifecycle. At widths up to 800 CSS pixels, the wandering planet uses a separate canvas that scrolls with its gap between frames. It uses at most 360 × 216 backing pixels and releases them when the planet leaves. If that canvas is unavailable, the planet uses the fixed night canvas.

Listen on `document` for `portfolio:sky-discovery`. Each deliberate transformation emits a frozen `detail` object with a `discovery` string of `wandering-planet`, `letter-to-the-stars`, `golden-comet`, `sky-ray`, `wind-kite` or `lantern-jelly`. The two-step discoveries emit `last-swallow` when the feather reunites the birds and `answering-star` when the light returns. Appearance, recall, scrolling, dismissal and automatic shooting stars do not count. A new encounter can emit the same value again. Nothing is stored.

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

[Quality](../../.github/workflows/quality.yml) runs the static and security verification, pinned screenshots and authenticated live reconciliation and Lighthouse audits on eligible maintainer-owned PRs. The aggregate `Quality gate` requires each mandatory job and permits live verification to skip only when its PR is ineligible. [Security](../../.github/workflows/security.yml) includes dependency, secret and CodeQL checks. [CodeScene configuration](../../.codescene) expresses code-health and test-file policies. Review the current PR results and live required status contexts before merging.

Local `npm run quality` runs source checks, the release build with link and asset checks, Playwright and Lighthouse. On Actions the static job builds once. The browser jobs verify the SHA-256 of the same archive of `dist` and its client graph before extraction. Keep these jobs on the same Ubuntu workspace path because the graph filename depends on the absolute build directory. The archive expires after one day. Rerun the full workflow if a partial rerun needs expired inputs. Only the original build job packages a deployment. The authenticated PR and pinned visual fixtures need their own builds.

On offline runs, the Lighthouse runner checks the source and runs unit tests before auditing the build. This overlaps the browser suites without competing with Lighthouse for CPU. Production source checks run on the build runner after synchronization. Find coverage in `portfolio-coverage` for offline runs and `portfolio-validation` for production. Static Lighthouse reports are in `portfolio-lighthouse`.

The two Playwright jobs each use two workers and install only their assigned engines. To inspect the split, run `npm run test:e2e -- --list --project chromium` and `npm run test:e2e -- --list --project firefox webkit`. The smaller compatibility suite includes expensive WebKit input tests and needs more Linux packages. Compare elapsed time including setup when rebalancing. Every matrix job must succeed. Required verification compares project-specific IDs and titles against unfiltered discovery and rejects missing, duplicate, misassigned, retried or failed results. Download `playwright-results` for individual durations in milliseconds, statuses and assignments. Failed runs retain separate logs, traces and screenshots.

On the hosted Ubuntu 24.04 runner, the Playwright setup step temporarily isolates the dedicated Microsoft Noble APT source. Ubuntu's signed repositories provide the Chromium, Firefox, and WebKit dependency set. The step restores the source after the dependency attempt, then downloads the pinned browsers. The isolation applies only to the exact Microsoft feed, and APT errors still fail the job.

[External Links](../../.github/workflows/links.yml) uses [Lychee](https://github.com/lycheeverse/lychee) to verify new HTTPS destinations against the pull request merge base. Changes that can affect rendering also check links from the existing verification build. The 04:37 UTC daily check uses a successful production build for the checked revision when its contribution, profile and activity observations are still fresh. If that inventory is missing or stale, the job reports partial coverage and checks the authored audit sources. The Monday schedule and manual dispatch check the README, guides, built HTML and provenance. Confirmed 404 and 410 responses fail the link job. Rate limits, server errors and timeouts are reported as inconclusive after a bounded retry. Comprehensive audits fail on unresolved results.

Scheduled and manual audits request the Vercel apex homepage and its sharing image directly. During migration, the Pages workflow stays manual and requires separate Pages and indexing approval while `VERCEL_PUBLISH_ENABLED` is off. The previous Vercel deployment is the pre-launch recovery target. After verifying the first accepted Vercel release and its rollback target, remove the manual Pages workflow, its environment and the temporary exact-URL link handling in a follow-up PR.

[Dependabot](../../.github/dependabot.yml) groups routine npm and Actions patch and minor updates monthly. Automatic rebasing is disabled. Review the exact Node 24 pin in `.nvmrc` during that maintenance cycle and update it promptly for Node security releases. Change `.nvmrc`, `engines.node` and `@types/node` together for a new Node major. Independent dependency security updates depend on the repository’s live alerts and automatic security update settings.

[PR labels](../../.github/workflows/pr-labeler.yml) reconciles the managed colors and descriptions in place. Use its default-branch manual dispatch to apply a metadata-only update to the repository label catalog.

## Vercel releases

`main` pushes and the 03:23 UTC schedule (10:23 Jakarta) refresh public GitHub contributions, profile, recent work and avatar data using the ephemeral Actions token. Quality verifies and reconciles one static Astro build, then copies the exact files into a Vercel Build Output API package. The manifest records the full revision, snapshot observation timestamps, file sizes and SHA-256 digests. The publish job rechecks that package, uploads it with the pinned CLI and probes every static file at the immutable deployment URL. It records both deployment IDs before promotion. Promotion requires fresh observations, the current `main` SHA and a stable production alias. The apex is checked again after promotion. A pre-promotion failure leaves the live alias on its previous deployment.

### Owner checklist for setup and cutover

1. In **Vercel → Project → Settings → Git**, verify the connected repository is `Yoruxyv/yoruxyv-portfolio-web`, production uses `main`, and native Git preview deployments are enabled. Verify the root is the repository root and the preview build is static Astro on Node 24. Keep preview deployment protection enabled. Confirm a real preview for the reviewed PR SHA in **Deployments** and inspect its `noindex` directive. Leave the existing production build and domains serving traffic during review and the first stage.
2. After approving staging, create the `vercel-production` environment under **GitHub → Settings → Environments** and restrict deployment branches to the exact branch `main`. Use a required reviewer for the first promotion if the repository plan supports that protection. Retain the branch restriction if reviewers are unavailable. Set environment variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` to the project’s account/team and project IDs. Create a short-lived deployment token in **Vercel → Account Settings → Tokens**, restricted to the project’s owning scope with the narrowest available permissions, and save it directly as the GitHub environment secret `VERCEL_TOKEN`. Use a project-only credential if available for the account. If the staged URL requires authentication, create a project-specific **Protection Bypass for Automation** under **Vercel → Project → Settings → Deployment Protection**, then save it directly as the same environment’s `VERCEL_AUTOMATION_BYPASS_SECRET`. [Vercel token management](https://vercel.com/docs/rest-api#authentication) · [Automation bypass](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)
3. Keep the repository Actions variable `VERCEL_PUBLISH_ENABLED` unset or `false`. Once the integration is on `main`, dispatch **Quality** on `main` with `release=stage`. Confirm the `vercel-deployment` artifact says `staging-verified` and records the immutable URL, manifest digest and previous deployment ID. Check the rendered contribution, profile, recent work and avatar data at the immutable URL. Confirm the current production URL still serves the recorded previous deployment.
4. After approving cutover, record the current project settings and preserve the previous deployment. In **Vercel → Project → Settings → Domains**, serve the deployment on `yoruxyv.dev` and permanently redirect `www.yoruxyv.dev` to the HTTPS apex preserving paths. Check DNS and certificate readiness before switching. Under **Settings → Environments → Production → Branch Tracking**, turn off **Auto-assign Custom Production Domains**. Under **Build and Deployment → Ignored Build Step**, select **Custom** and enter `test "$VERCEL_ENV" = production` exactly. Enable Vercel’s system environment variables so `VERCEL_ENV` is present. Exit code zero skips Git production builds and exit code one retains Git previews. Check for in-flight native production deployments before proceeding. [Staged production releases](https://vercel.com/docs/deployments/promoting-a-deployment) · [Ignored Build Step](https://vercel.com/docs/project-configuration/project-settings#ignored-build-step)
5. Set the GitHub repository Actions variable `VERCEL_PUBLISH_ENABLED=true` and dispatch **Quality** on `main` with `release=publish`. Enable it outside the scheduled run window to control which run publishes first. Confirm `production-verified`, matching deployment IDs and the public apex responses. Set the GitHub repository **About → Website** to the full `https://yoruxyv.dev/` URL. Leave `PORTFOLIO_ALLOW_INDEXING` unset until licensing, asset rights and release acceptance are approved. Verify the next natural daily schedule and weekly link audit. Routine pushes and daily refreshes each create one prebuilt deployment. Native PR previews remain independent.

### Recovery

A `staging-verification-failed` receipt means this run stopped before requesting promotion. Compare the active alias to the previous deployment ID in the receipt. With a `promotion-requested` receipt, check the active alias in Vercel because a timed-out promotion can still complete. With `promoted` or `production-verification-failed`, promotion returned successfully and the live alias may already have moved. Verify the apex against the saved release before considering another publication. [Vercel deployment states](https://vercel.com/docs/deployments/promoting-a-deployment)

Each phase starts immediately and has one 45-second deadline. A `404` for a manifest-listed fingerprinted asset can trigger a fresh pass in either phase. Staging rechecks the immutable deployment's identity and the previous production alias. After promotion the apex alias must point directly to the staged ID in the expected project before every pass and again after all files pass.

Only production can retry a localized HTML mismatch on `/`, `/id/` or `/zh/`. The response must be HTTP 200 with `x-vercel-cache: HIT` and valid indexing and cache policy. The verifier looks up the recorded `previousProductionId` in the same project, checks its production target, ready state, source revision and distinct manifest digest, then reads the same path on its immutable host. It requires the previous revision's source link and an exact match to the observed length and SHA-256. Scheduled releases can share a revision. A cache hit, matching size or matching commit alone cannot establish which release served a page.

Both cases share at most three retries after 2, 5 and 10 seconds. Evidence requests count against the same deadline. Each retry starts the full manifest check again. Only the promoted release's exact lengths and SHA-256 digests can pass. An unexplained mismatch, unavailable evidence, incorrect alias or failed policy check stops verification, including when another request in the same batch could be retried.

The receipt retains sanitized staging diagnostics under `stagingVerification`, post-promotion diagnostics under `verification`, and the original rollback target. Inspect `failures[].mismatch` for expected and observed lengths and digests. When checked, `previousPage` records `matched`, `different`, `invalid-identity` or `unavailable`. Compare the receipt's manifest digest with the exact `portfolio-production-release` artifact and check every public static path against it. Verification retries only make read requests. Rerunning the publication job creates another staged deployment and can promote again.

If the active deployment needs rollback, set `VERCEL_PUBLISH_ENABLED=false` and cancel pending publication runs before using **Vercel → Deployments → Instant Rollback**. Confirm the previous ID from the receipt is still eligible, because Hobby permits rollback only to the immediately previous production deployment. Verify the apex after rollback and retain the receipt. [Vercel rollback](https://vercel.com/docs/instant-rollback)

## Reading an Actions run

```mermaid
flowchart TD
  Site[Static site and discovery] --> Browser[Chromium and compatibility reports]
  Site --> LH[Lighthouse]
  Browser --> Required[Required verification]
  LH --> Required
  Site --> Required
  Security[Scans and CodeQL] --> Required
  Required --> Gate[PR quality gate]
  Live[Eligible live synchronization] --> Gate
  Visual[Visual regression] --> Gate
  Required --> Links[External links]
  Required -->|Eligible production run| Stage[Verify release archive and stage]
  Stage -->|Promotion enabled and checks pass| Verify[Promote and verify production alias]
```

Read [quality.yml](../../.github/workflows/quality.yml) for event conditions and title checks, [verify.yml](../../.github/workflows/verify.yml) for the shared build and browser matrix and [security.yml](../../.github/workflows/security.yml) for workflow validation, secret scanning and CodeQL. External links have a separate result. On a report mismatch compare the discovery revision, project, native test ID and full title path before rerunning. A second attempt cannot repair missing evidence in the first report.

For deployment failures distinguish [archive preparation](../../scripts/release/vercel-release.ts) from [staging and promotion](../../scripts/release/vercel-publish.ts). Preserve deployment and rollback identities and follow [recovery](#recovery). A PR release artifact is verification evidence. Only the separately conditioned production job can promote through this workflow.
