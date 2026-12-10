# Hans Valerie · Starry Night portfolio

A personal portfolio of developer tools, engineering case studies, and open-source contributions, set against Vincent van Gogh’s _The Starry Night_.

![Desktop portfolio hero with Hans Valerie’s introduction over Vincent van Gogh’s The Starry Night](docs/assets/starry-night-hero.webp)

## Selected work

- **Tachyron** explores parallel image processing through a benchmark with inspectable measurements and output checks. [Benchmark evidence](https://github.com/Yoruxyv/tachyron/blob/4179664eda4681d7ee42cc8ba163b73aafaac71c/docs/evidence/cross-device-benchmark/README.md)
- **Semantix** is an asynchronous Python library that caches responses for semantically similar prompts.
- **RepoDitor** is a Windows desktop editor for local R.E.P.O. saves, with typed operations, validation, and backups.
- **PanganKita** is a Flutter team prototype for discovering and collecting surplus food nearby in Indonesia.

The contribution archive links to merged pull requests and shows the source and tests behind selected code, documentation, and localization changes.

## Run locally

Use the Node.js 24 release pinned in [`.nvmrc`](.nvmrc). Install dependencies with `npm ci` from the repository root.

| Mode                | Command                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Offline development | `npm run dev` uses the bundled profile image and historical contribution data.                                      |
| Live development    | Run `gh auth login` or provide an existing `GH_TOKEN`, then run `npm run dev:live` to refresh the public snapshots. |
| Static preview      | Run `npm run build`, then `npm run preview` to serve `dist/`.                                                       |

Use `npm run sync` to refresh all three public snapshots without starting the dev server. The maintainer guide covers shell-specific commands, credential handling, and previewing an authenticated build at the release subpath. [Local previews and synchronization](docs/content-and-sync.md#local-preview-commands)

To run the local quality gate, install the browsers with `npx playwright install chromium firefox webkit`, then run `npm run quality`. Run `npm run content:check` for editorial changes and `npm run typecheck` to verify Astro and TypeScript configuration. In VS Code, use the recommended Astro extension and select **TypeScript: Select TypeScript Version → Use Workspace Version**. [Verification and release](docs/verification-and-release.md) · [Windows compiler file-lock recovery](docs/verification-and-release.md#windows-astro-compiler-file-lock)

## Architecture and customization

Astro renders static HTML and media from editorial JSON and optional GitHub snapshots. TypeScript in the browser handles navigation, dialogs, contribution filters, and motion. GitHub acquisition and validation run before the build. [Architecture and styling](docs/architecture.md)

Edit the [profile](src/content/profile.json), [project catalog](src/content/projects.json), or [contribution stories](src/content/stories.json), then run `npm run content:check`. The [customization guide](docs/content-and-sync.md#change-the-portfolio) covers identity, screenshot provenance, and theme tokens. See [search and sharing](docs/search-and-sharing.md) for release metadata and the website’s sharing card.

## Maintenance and feedback

This personally maintained repository is public for inspection, learning, and adaptation under its applicable licensing terms. Permission to reuse the software does not grant permission to submit changes to this repository.

- The [issue tracker](https://github.com/Yoruxyv/hans-portfolio-web/issues) is open for bug reports, factual corrections, and suggestions.
- Pull requests are restricted to authorized collaborators. Dependabot remains enabled. All changes require maintainer approval and must pass the existing quality gates.
- External link checks verify PR changes and run daily. The Monday audit also checks the full documentation and rendered site. [Hosted checks](docs/verification-and-release.md#hosted-checks-and-maintenance)
- Report vulnerabilities through the designated private channel in the [security policy](SECURITY.md).

## License & Attribution

Hans Valerie ([@Yoruxyv](https://github.com/Yoruxyv)) created this portfolio. This draft proposes **AGPL-3.0-only** for the original software and design implementation identified in the [licensing scope](docs/licensing.md). The proposed grant takes effect only when the maintainer approves and publishes it. See the [GNU AGPL v3 text](LICENSE) and [NOTICE](NOTICE) for the proposed terms and attribution.

See the [third-party notices](THIRD_PARTY_NOTICES.md) for the portfolio’s project references and for material reproduced or bundled here.
