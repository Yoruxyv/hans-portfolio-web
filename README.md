# Hans Valerie · Starry Night portfolio

A static Astro portfolio for Hans Valerie’s projects and public open-source contributions. Astro renders the content at build time. TypeScript controllers in the browser handle navigation, dialogs, filters, and artwork.

## Run locally

Use Node.js 24.x. The repository’s `.nvmrc` sets the same major version in CI. Run `npm ci` in the repository root before starting either preview.

| Preview                        | Commands in Windows PowerShell or Linux Bash                                                       |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| Offline development            | `npm run dev`                                                                                      |
| Authenticated live development | Sign in once with `gh auth login`, then run `npm run dev:live`. An existing `GH_TOKEN` also works. |
| Static output                  | Run `npm run build`, then `npm run preview` to serve `dist/`.                                      |

Offline mode uses the historical contribution fixture and bundled profile image. The live command refreshes the public snapshots before starting Astro so you can preview the activity timeline. Follow the maintainer guide for shell-specific environment commands and a live static preview at the GitHub Pages subpath. [Local preview commands](docs/content-and-sync.md#local-preview-commands)

To test all supported browsers and the local quality gate, install Chromium, Firefox and WebKit with Playwright, then run `npm run quality`.

## Editing in VS Code

Open the repository root, run `npm ci` under Node 24, and install the recommended Astro extension. In a TypeScript file, use **TypeScript: Select TypeScript Version → Use Workspace Version** to load the lockfile’s SDK from `node_modules/typescript/lib`. Keep personal preferences in VS Code User Settings. Run `npm run typecheck` to verify resolution of the inherited Astro config. [VS Code workspace TypeScript](https://code.visualstudio.com/docs/typescript/typescript-transpiling#_using-the-workspace-version-of-typescript) · [Recover from a Windows compiler file lock](docs/verification-and-release.md#windows-astro-compiler-file-lock)

Run `npm run content:check` before previewing edits. The [customization table](docs/content-and-sync.md#change-the-portfolio) lists the file for each change.

## Maintainer guides

- [Architecture and styling](docs/architecture.md) explains folder ownership, browser entry points, scoped styles and rendering lifecycles.
- [Content and GitHub synchronization](docs/content-and-sync.md) explains what to edit, what updates automatically, and how to recover a refresh.
- [Verification and release](docs/verification-and-release.md) covers local checks, CI, Dependabot and a planned GitHub Pages release.
- [Evidence and asset credits](docs/evidence-and-credits.md) links the historical benchmark, artwork, fonts, screenshots and quotation sources.

## Attribution

Hans Valerie ([@Yoruxyv](https://github.com/Yoruxyv)) created this portfolio. If you reference or reuse parts of it, please credit Hans and link to [the original repository](https://github.com/Yoruxyv/hans-portfolio-web). Please get in touch before substantially reusing or republishing the portfolio.

Artwork, typefaces, third-party screenshots and other assets carry their own credits and rights. [Evidence and asset credits](docs/evidence-and-credits.md)
