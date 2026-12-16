# Visual regression fixtures

The Quality workflow runs these comparisons in its content-addressed Linux amd64 Playwright image. The lockfile supplies Chromium. The configuration fixes the locale, timezone, device scale, color scheme and reduced-motion preference. The cases load the frozen contribution fixture and the site's Manrope font. The hero uses its static artwork fallback so the comparisons have stable pixels. Normal renderer transitions and keyboard behavior are covered by the browser suite.

Run `npm ci`, `npx --no-install playwright install chromium --only-shell`, `npm run build`, and `npm run test:visual` inside the pinned image defined in [Quality](../../.github/workflows/quality.yml). Set `PORTFOLIO_BASE=/yoruxyv-portfolio-web/`, `PORTFOLIO_REQUIRE_LIVE=0`, and `PORTFOLIO_VISUAL_CONTENT=1` to match CI.

The fixture build reads [the frozen editorial content and screenshots](../fixtures/visual). Keep them independent of routine edits to the portfolio. `PORTFOLIO_VISUAL_CONTENT=1` enables the fixture and is rejected for live builds. The same fixture job runs the browser benchmark and story cases with `npm run test:e2e -- --project=chromium --grep benchmark`. The ordinary browser suite uses current authored content.

The initial expected images came from the post-R1 app tree at `353d42de75953c6be7118b06863ec7d2883484b5`. Normal runs keep expected images read-only. For an approved visual change, capture only the affected test with `npm run test:visual -- --grep '<case>' --update-snapshots=all` in the pinned image and review the image diff before committing.
