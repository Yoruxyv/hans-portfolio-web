# Dependency and ownership guide

Run both `npm run boundaries:check` and `npm run lint`. The dependency graph reads Astro frontmatter and executable client scripts. It reports glob calls there as non-literal references because it cannot enumerate their targets. The graph does not parse template expressions.

ESLint covers that gap for dynamic `import()` and direct `import.meta.glob()` calls in templates, including attributes, spreads and nested JSX. The selector follows the extractor's `glob` prefix for dot calls. It does not resolve aliases or computed properties. Import explicit module paths in frontmatter and render the resulting values. Keep browser imports in client scripts. See the [regression register](../engineering/regression-register.md) for fixtures and upgrade checks.

## Composition and lifetimes

The locale routes delegate to [Portfolio](../../src/components/Portfolio.astro). Its Astro frontmatter reads snapshots and metadata. Its script loads [browser startup](../../src/browser/start.ts), which owns the page abort signal and coordinates the two renderers. A persisted page suspends its existing controllers. A real teardown releases them.

Inside [sky](../../src/sky), import local implementation files relatively and use `@/sky/<owner>/...` across owners. Keep portable browser primitives in `src/shared`. Put a reusable sky-only primitive in `sky/core` when it has multiple consumers. The depth manifest stays portable because build-time media validation also uses it.

| Owner      | Contract                                                                                                                                                                                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| build      | Artwork metadata and localized Astro fragment generation. The shell and [fragment route](../../src/pages/%5Bassets%5D/%5Bname%5D.%5Bfingerprint%5D.txt.ts) derive the fingerprint and integrity digest from the same rendered bytes. Keep scene declarations aligned with the six alias imports. |
| painting   | WebGL, fallback surfaces and the active flight collection. The hero can retain a Nursery flight after the visit ends and releases its definitions on completion or cancellation.                                                                                                                 |
| village    | Window focus, dialog shells and the base flight. The final lower-sky focus rules stay at the end of village.css to preserve cascade order. Only Wind and Moonkeeper import flight.css for the adaptive continuation. Sound follows the desk-star-flight animation events.                        |
| experience | The loader starts independent requests together and owns the timeout, retry and dialog cache. Each visit owns the mounted clone, bitmap, observers and cancellation signal. Only verified same-origin fragments reach the template.                                                              |
| night      | The initial starfield loads encounters on demand. Visitor implementations belong to one deferred renderer.                                                                                                                                                                                       |
| audio      | The initial cue interface keeps global effects and the kitten recording deferred. The soundscape loads music separately. Environmental controls load the common layer with bird and bugs.                                                                                                        |

The loader caches successful resources per dialog. A scene can also own a separate cache. [Train](sky.md#train-artwork-across-visits) retains encoded artwork across visits in one document. [Environmental audio](sky.md#listening) retains recordings only while its mix lives. When debugging a warm reopen, check which owner released the resource before changing the loader.

## Scene changes

Atlas, Nursery, Visitor, Moonkeeper, Wind and Train each own a scene root, a deferred stylesheet and a browser entry exporting `mount`. Keep private artwork, motion and recordings within the owner. Moonkeeper path geometry is build-only. Wind and Train each load their own recording module on demand.

1. Check the [build registry](../../src/sky/build/scene-content.ts), [dialog metadata](../../src/sky/village/VillageScenes.astro) and [dynamic imports](../../src/sky/experience/experience-loader.ts) together. Keep stylesheet and texture URL imports external. Use erased type imports for visit contracts.
2. Review the [independent ownership declarations](../../scripts/performance/performance-ownership.ts) and [delivery budgets](../operations/verification-and-release.md#delivery-budgets). A source move can change Vite module IDs and compressed sizes even when entry filenames stay constant.
3. Run `npm run imports:check` and `npm run boundaries:check`. The Astro-aware graph checks nested owners, private entries and cycles. The release build and asset checker verify the actual emitted resources, hashes and deferred edges.

## Verification ownership

[Unit tests](../../tests/unit) group portable behavior by feature and tooling responsibility. Collect expanded parameterized cases with `npx --no-install vitest list --json --no-staticParse`. Compare names within each mapped file as a multiset because separate inputs can have identical display titles.

[Browser tests](../../tests/e2e) group page workflows, contribution behavior, performance and sky interactions. The sky suites cover village activation, rendering, audio and individual experiences. Keep [frozen fixtures](../../tests/fixtures/visual) and [visual snapshots](../../tests/visual/snapshots) independent of ordinary content changes.

When moving a spec, compare project, mapped path and every nested title against the previous discovery. Recheck the explicit Firefox and WebKit selectors in [Playwright configuration](../../playwright.config.ts). Within a revision the [report merger](../../scripts/ci/merge-playwright.ts) requires exact native IDs and title paths from discovery and both execution groups. Never combine reports from different revisions.
