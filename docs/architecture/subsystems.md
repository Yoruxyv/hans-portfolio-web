# Subsystem map

Follow the arrows from a consumer to the code or data it uses. The dotted edges mark deferred imports. See [ownership rules](boundaries.md) for import spelling, allowed crossings and test placement.

```mermaid
flowchart TD
  Routes[Locale routes] --> Portfolio[Portfolio.astro]
  Portfolio --> Features[Feature templates and loaders]
  Portfolio --> Head[SEO Head]
  Portfolio --> Shell[VillageScenes]
  Shell --> Registry[Build scene registry]
  Fragments[Text fragment route] --> Registry
  Registry --> Scenes[Localized scene templates]
  Portfolio --> Start[Browser startup]
  Start --> Controllers[Feature controllers and navigation]
  Start --> Painting[Painting and lower sky]
  Start --> Discovery[Discovery and village windows]
  Discovery --> Loader[Experience loader]
  Loader -.-> Runtime[Presentation and selected mount]
  Start -.-> Audio[Soundscape]
  Controllers --> Shared[Shared primitives]
  Runtime --> Shared
```

## From a URL to an interaction

The [routes](../../src/pages) for English, Indonesian and Simplified Chinese compose [Portfolio](../../src/components/Portfolio.astro). [pageLanguage](../../src/i18n/index.ts) resolves the pathname relative to the configured base and supplies translation, date and number helpers. The Chinese route uses `zh-Hans` and preloads the Chinese subset. Check the [locale catalogs](../../src/i18n/locales), [editorial schemas](../../src/content/editorial-schema.ts) and [translation tests](../../tests/unit/content) together. A locale change creates another document, so only explicitly persisted state can cross it.

[Head](../../src/seo/Head.astro), [site settings](../../src/seo/site.ts) and the sitemap and robots routes control public metadata. Trace a wrong canonical, alternate or preview policy through the [search guide](../operations/search-and-sharing.md) and [build tests](../../tests/unit/build/seo-build.test.ts). Keep the deployment base consistent for fragments and media too.

| Area                                          | Follow the data                                                                                                                                                                                                                                                                                              | Regression checks                                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [Profile](../../src/profile)                  | `identity.ts` pins the approved account. `editorial.ts` supplies localized copy. Check `load.ts` and `snapshot.ts` for observed profile data and avatar validation, the profile asset route for delivery and `contact.browser.ts` for contact interaction.                                                   | [Profile](../../tests/unit/profile) and [portfolio](../../tests/e2e/portfolio)                                                            |
| [Projects](../../src/projects)                | `definition.ts` and `catalog.ts` govern cards and technology names. Match screenshots to [provenance](../../src/content/provenance.json) through `media.ts` and the screenshot route. `screenshot.browser.ts` controls the lightbox independently of the catalog.                                            | [Catalog, icons and media](../../tests/unit/projects)                                                                                     |
| [Contributions](../../src/contributions)      | `load.ts` selects the snapshot. `model.ts` supplies totals to the hero. `stories.ts` connects selected work to editorial evidence. `archive.browser.ts` operates on rendered records. Multiple categories can describe one PR, so adding category counts can overstate the total.                            | [Snapshot validation](../../tests/unit/contributions) and [empty archive](../../tests/e2e/contributions/archive-empty.spec.ts)            |
| [Activity](../../src/activity)                | `load.ts`, `model.ts` and `presentation.ts` feed `RecentWork.astro`. An absent section in fixture mode differs from a verified empty live result. Check [eligibility](../engineering/content-and-sync.md#activity-timeline) before changing a filter.                                                        | [Activity](../../tests/unit/activity) and [GitHub](../../tests/unit/github)                                                               |
| [Evidence](../../src/evidence)                | `Benchmark.astro` and `measurements.ts` turn pinned observations into a summary. `studio.browser.ts` manages inspection. Keep warmups, workload, hardware and [upstream license](../provenance/evidence-and-credits.md) attached to the interpretation. Never refresh historical evidence through live sync. | [Portfolio browser suite](../../tests/e2e/portfolio) and [template accounting](../../tests/unit/performance)                              |
| [Navigation](../../src/browser/navigation.ts) | Scroll, resize and hash updates share a scheduled frame. Separate reveal and reset margins prevent repeated reveals near a boundary. Check [responsive styles](overview.md#css-and-responsive-behavior) and [dialog focus](../../src/browser/dialogs.ts) on small screens.                                   | [Navigation state](../../tests/e2e/portfolio/navigation-state.spec.ts) and [localization](../../tests/e2e/portfolio/localization.spec.ts) |

### Snapshot selection

In fixture mode the contribution loader uses bundled history, the profile loader leaves the bundled avatar in place and the activity loader omits the live feed. In live mode all three validate their own observations against the [freshness window](../../src/shared/freshness.ts). A failed live check stops the build. The activity loader checks merge dates against the observation time, so a later build does not silently change membership. See [snapshot handoff](../engineering/content-and-sync.md#snapshot-handoff) for recovery after a partial refresh.

### Browser lifetime

[Startup](../../src/browser/start.ts) binds controllers with one page signal. Optional painting, night and discovery mounts are isolated. Dialog observation gates background motion separately from the user's setting. Persisted pagehide keeps the bindings for pageshow. Final exit disconnects the observer, aborts listeners and disposes both renderers. Reuse [shared](../../src/shared) listener and resize helpers so a second mount cannot inherit handlers. Continue to the [creative subsystem guide](sky.md) for resources with shorter lifetimes.
