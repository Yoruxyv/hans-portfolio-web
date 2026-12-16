# Feedback and maintenance

If something goes wrong or you have a suggestion, **[open a GitHub Issue](https://github.com/Yoruxyv/yoruxyv-portfolio-web/issues)**. Hans Valerie (@Yoruxyv) is the sole maintainer of this personal portfolio. Only Hans opens pull requests here. Please share proposed fixes in an issue.

For bugs, include the page URL, steps to reproduce, what you expected and what happened. For rendering problems, include the locale, viewport, input method, browser and motion setting. Remove tokens, local paths and private account data from reports.

For security vulnerabilities, use the [private reporting channel](SECURITY.md). Keep details out of public issues.

## Owner-only maintenance workflow

These steps describe how Hans reviews changes to the original portfolio. Independently maintained forks set their own contribution policies.

1. Start from clean, current main in the original checkout. Use one conventional branch per change, such as `docs/scene-guide`. Leave unrelated work intact.
2. Use [the pinned Node 24 version](.nvmrc) and npm. Run `npm ci` then `npm run dev`. Open the printed URL and compare the same section at `/`, `/id/` and `/zh/`. No account is needed. For a static smoke test run `npm run build` then `npm run preview`.
3. Choose the [content recipe](docs/engineering/content-and-sync.md#change-the-portfolio) or find the [owning module and tests](docs/architecture/subsystems.md). Trace the Astro output and its browser controller before editing either. Keep server data out of client imports and preserve the [feature boundaries](docs/architecture/boundaries.md).
4. Preserve the painting crop, timings, silence, type and focus order. Try narrow touch and keyboard layouts, reduced motion, dismissal and reopen. Confirm that an unavailable optional device still leaves readable content. Keep deferred assets behind their existing triggers.
5. Follow the [verification workflow](docs/engineering/development.md). Report checks actually run, skipped checks and remaining uncertainties in the [PR template](.github/PULL_REQUEST_TEMPLATE.md). Supply authoritative sources for new claims and compare delivery costs for shipped changes. Open one draft PR and wait for independent review. Production promotion belongs to the [release process](docs/operations/verification-and-release.md#vercel-releases).

Read the [licensing scope](docs/licensing.md), [NOTICE](NOTICE) and [third-party notices](THIRD_PARTY_NOTICES.md) before reuse. Keep upstream credits, document modifications and provide corresponding source where required. Check rights separately for editorial text, identity, artwork and recordings. Include provenance with authorized replacements.

## Documenting contracts

Write for someone about to call or change the API. Start with what the caller can rely on. Describe parameter meaning, units, coordinate system, permitted inputs and defaults where the signature leaves a choice. Explain observable mutations, return sentinels, errors and resource ownership. For asynchronous work, say who cancels it and what happens to late results. Keep the reason for an algorithm or compatibility workaround beside the relevant decision.

- Use JSDoc or TSDoc directly above TypeScript and JavaScript declarations. Prefer one sentence for small contracts. Add `@param name - meaning`, `@returns`, `@throws` and a short `@example` when they clarify use. Keep types in the signature. Compare [verified fetch](src/sky/core/verified.ts) with [listener ownership](src/shared/listen.ts).
- Use Google-style Python docstrings with a summary and applicable Args, Returns and Raises sections. Describe filesystem effects and partial failure like the [artwork generator](scripts/media/generate-artwork.py).
- Put component notes inside Astro frontmatter above Props or the build step. Explain required markup, IDs, localization or asset relationships. Use ordinary CSS block comments for section boundaries, cascade dependencies and motion or forced-color exceptions.
- In tests, explain what a synthetic input distinguishes and which regression it protects. Keep obvious operations uncommented. Review the corresponding docs and emitted resources whenever a contract changes.
