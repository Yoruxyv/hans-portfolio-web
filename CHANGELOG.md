# Changelog

All notable changes to A Living Starry Night are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

## 1.0.0 - 2026-12-16

### Added

- A responsive, interactive interpretation of Vincent van Gogh’s _The Starry Night_ with six village experiences, discoveries in the lower sky, and the Celestial Atlas to record discoveries in the browser.
- A developer portfolio with selected projects, engineering evidence, recent activity, and an open-source contribution archive linked to merged pull requests.
- Sound of the Night, an optional ambient soundtrack, and an illustrated Colophon on the painting, the site’s design, and its musical influences, including Yorushika and n-buna.
- English, Indonesian, and Simplified Chinese pages with localized scene content and sharing metadata.
- Maintainer guides for architecture, development, production verification, and recovery, plus a README showcase and documented [licensing scope](docs/licensing.md) and [artistic credits](docs/provenance/evidence-and-credits.md).

### Changed

- Prioritized the painting’s initial image, loaded village scenes on demand, deferred offscreen rendering, and reused verified scene resources between visits. Automated checks enforce download and canvas allocation budgets.
- Organized the static Astro site into feature modules with enforced dependency boundaries and shared dialog and scene lifecycle handling.
- Established hosted browser, visual, and security checks, and verified the static Vercel output before promoting it to production.
- Aligned the repository and canonical site identity, refined localized sharing cards, and exposed the sitemap and structured site and author metadata.

### Fixed

- Improved keyboard focus on village windows and synchronized reduced-motion handling across the painting and page. Dialogs return focus to their opening controls.
- Stabilized the lower-sky artwork during mobile scrolling and retained Canvas 2D and still-image fallbacks for the painting.
