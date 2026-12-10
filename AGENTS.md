# Repository instructions

Before changing or adapting this portfolio, read [LICENSE](LICENSE), [NOTICE](NOTICE), the [licensing scope](docs/licensing.md), and the [evidence and asset credits](docs/evidence-and-credits.md).

- Preserve applicable copyright notices, attribution terms, license references, and third-party notices. Respect the license status recorded in NOTICE and applicable Corresponding Source obligations. Preserve accurate origins and identify modifications where required.
- When adapting the portfolio, replace Hans Valerie’s identity, branding, reserved editorial content, and identity-linked snapshots with your own authorized material. Keep upstream attribution in the applicable notices and avoid implying affiliation or endorsement.
- Follow the [architecture guide](docs/architecture.md). Preserve the static build and browser boundaries, asset and performance budgets, accessibility, security checks, and frozen evidence. Use the [content guide](docs/content-and-sync.md) for authoring and provenance.
- Run the checks relevant to the consolidated change. Use the [existing hosted gates](docs/verification-and-release.md) for full verification and rerun affected checks when their inputs change.
- Inspect Git status before switching branches and preserve unrelated changes. Use the original checkout and a conventional branch such as `docs/short-description`. Require maintainer authorization for worktrees, commits, pushes, and PRs. Use a focused PR for each scoped change and stop for independent review. Direct pushes to the default branch, auto-merge, and protection bypass are prohibited.
