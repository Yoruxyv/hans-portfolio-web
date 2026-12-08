# Hans Valerie · Starry Night portfolio

A static Astro portfolio for Hans Valerie’s work and public open-source contributions.

## Development

Use Node.js 24.x and install the locked dependencies. If you use `nvm`, run `nvm install` and `nvm use` from the repository root. CI reads the same `.nvmrc`. Build output is written to `dist/`.

```sh
npm ci
npm run dev
npm run build
npm run preview
```

Run `npx playwright install chromium firefox webkit` once, then run `npm run quality` for formatting, imports, boundaries, lint, type checks, coverage, the static build, link and asset integrity, Playwright with axe, and Lighthouse. Lighthouse uses an installed Chrome or an explicit `CHROME_PATH`. The browser suite can use a local Chromium executable via `PORTFOLIO_CHROME`. Use `npm run imports:preview` and `npm run imports:fix` to inspect and normalize imports.

## Dependency maintenance

Dependabot combines npm and GitHub Actions patch and minor version updates into one monthly PR with a Conventional Commit title. Automatic rebasing is disabled. Review major upgrades in separate maintainer-reviewed PRs. Update `.nvmrc`, `engines.node`, and `@types/node` together when adopting a new Node.js major.

Dependabot security PRs run independently of the monthly schedule when repository alerts and automatic security updates are enabled. Keep grouped security updates disabled to retain individual security PRs. A security fix may require a major upgrade.

## Content and evidence

- `src/content/` owns project narratives, contribution stories, public contact details, and media provenance. The curated profile and quotation are in their corresponding Astro sections.
- `src/evidence/tachyron/` holds the pinned experiment report and raw records. The explorer calculates time, sample standard deviation, and speedup from the recorded observations. Sampled peak memory is read from the pinned results. The experiment is historical and the device labels remain anonymized.
- `src/contributions/` owns the validated snapshot contract, ordering, and derived counts. `scripts/github/` acquires and reconciles the public data. The checked-in V14 fixture has historical repository and PR identifiers. Fresh snapshots use GitHub repository IDs and PR node IDs.
- `src/components/` renders the page and dialog templates at build time. `src/browser/` manages the interactions. `src/sky/` owns the painted hero and lower starfield rendering lifecycles.

## Refresh and hosting

Development and pull requests use the V14 fixture. The Pages workflow requires a successful fresh GitHub snapshot before building. It uses the destination repository’s current metadata and includes public merged PRs by Yoruxyv only when the destination has more than 100 stars and its owner falls outside the two excluded owners. Every searched candidate is accounted for. Search partitions disjoint UTC creation dates when the GitHub ceiling is reached. Pagination and changed-file totals must reconcile before publication.

Classification uses changed paths for code, docs, and localization. A PR may have several categories or appear only under All work. Reviewed exceptions in `scripts/github/overrides.json` use the PR node ID, explicit categories, and a reason. A refresh replaces its local snapshot atomically and carries the successful observation time. Retrying Deploy portfolio on the default branch reruns acquisition and all verification. The prior Pages site stays live when a run fails.

The Pages job is configured for the `/hans-portfolio-web/` project site. A maintainer must enable GitHub Actions as the Pages source and allow the default branch in the `github-pages` environment. The daily workflow runs at 03:23 UTC, or 10:23 Jakarta time. GitHub may delay scheduled jobs and can disable schedules in an inactive public repository. Use **Run workflow** on the default branch to refresh manually.

The supplied GitHub rulesets are in `.github/rulesets/`. Import them after GitHub has registered the **Quality gate** check. Both target the default branch and preserve the exported maintainer’s always-bypass setting. Verify the bypass identity and repository ruleset availability before enabling them. Keep dependency advisories at moderate severity or higher blocking, resolve findings before release, and review CodeQL alerts in GitHub Security.

## V14 parity

The dated V14 fixture is the visual baseline. Compare both sites with the same contribution rows, browser, viewport, loaded fonts, and reduced-motion setting. A refreshed archive can change counts, dates, and the height of the contribution list. Sections below the list follow its natural height.

The browser selects a responsive derivative of the original V14 painting for both the poster and canvas. Manrope is served as lossless WOFF2 with the original glyph outlines and metrics. Current navigation links use the accessible `aria-current="location"` state with the V14 underline. The story teasers use valid phrasing markup inside their buttons. Native dialogs restore keyboard focus to the trigger, and a drag from inside a dialog to its backdrop leaves it open.

## Attribution

_The Starry Night_, Vincent van Gogh, 1889. The public-domain V14 JPEG remains the canonical source and format fallback. Its checksum and ICC profile, the responsive encoding recipe and checksums, and artwork attribution are in [provenance.json](src/content/provenance.json). Run `python scripts/generate-artwork.py` with the recorded Pillow and codec versions to reproduce the derivative files. [MoMA](https://www.moma.org/collection/works/79802) · [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:VanGogh-starry_night.jpg) · [Manrope OFL](public/media/manrope-OFL.txt)
