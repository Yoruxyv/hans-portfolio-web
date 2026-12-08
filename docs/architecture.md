# Architecture and styling

## Entry points and ownership

[The Astro route](../src/pages/index.astro) assembles the page, resolves static content and snapshots, imports the site styles, and loads [the browser entry point](../src/browser/start.ts) from an Astro script block. The static host serves the generated HTML, media and browser bundle. The deployed page can run without a GitHub API session.

| Location                                     | Responsibility                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [`src/pages/`](../src/pages)                 | The public route and the prerendered avatar asset.                                                                        |
| [`src/profile/`](../src/profile)             | About markup and styles, public identity, curated contact and social links, the profile schema and its build-time reader. |
| [`src/projects/`](../src/projects)           | Curated project copy and ordering, repository identities, display assets and project card markup and styles.              |
| [`src/contributions/`](../src/contributions) | The contribution domain, historical fixture, live snapshot loader and archive styling.                                    |
| [`src/activity/`](../src/activity)           | The recent-work schema, validated build-time reader, and section markup and styles.                                       |
| [`src/evidence/`](../src/evidence)           | Benchmark measurements, historical records and evidence-dialog styling.                                                   |
| [`src/components/`](../src/components)       | Page chrome and section or dialog markup shared across the route.                                                         |
| [`src/browser/`](../src/browser)             | The page lifetime, navigation, archive filters, clipboard handling, native modal behavior and evidence interactions.      |
| [`src/sky/`](../src/sky)                     | WebGL and Canvas 2D painting, the lower starfield, and artwork interaction and styling.                                   |
| [`src/shared/`](../src/shared)               | Small primitives such as base-aware media paths, artwork metadata and observation age.                                    |
| [`scripts/github/`](../scripts/github)       | GitHub API read, reconciliation, image preparation and atomic snapshot publication.                                       |

Data acquisition writes local snapshots before Astro compiles the site. Astro frontmatter can read the snapshots, load project data and emit HTML. Astro client scripts and browser controllers use rendered data and browser APIs. The dependency checks inspect both ASTs, follow authored dependencies transitively and enforce the permitted directions.

When a checker reports a chain through a shared module, follow that chain back to its first browser entry. Move file access or acquisition into build-time code and pass the minimum rendered data the browser needs. Use `import type` for dependencies intended to disappear from the emitted module, since named-list type specifiers can preserve a module load under this project’s TypeScript settings. [Boundary checker](../scripts/check-boundaries.ts) · [Dependency Cruiser configuration](../dependency-cruiser.config.mjs)

## CSS and responsive behavior

[The ordered stylesheet entry](../src/styles/portfolio.css) imports [semantic tokens](../src/styles/tokens.css) and [base rules](../src/styles/base.css) before feature styles. Cross-section selectors and shared typography belong in the base or layout styles. The hero composition, artwork, public archive, evidence and closing each own their responsive rules. About and Project styles are colocated with the components.

Astro scopes the screenshot dialog and copy feedback where their controls are rendered. The `where` strategy keeps the scope marker from adding selector specificity. Keep JavaScript-managed attributes such as `data-copy-feedback`, `data-painting-renderer` and `aria-pressed` aligned with their styles and tests. Responsive, print and reduced-motion rules belong with their feature when they have a single owner.

Run `npm run style` for native CSS, Astro style blocks and static inline style attributes. The benchmark chart’s dynamic bar width is exercised through the rendered explorer. When changing the cascade, check breakpoint edges, print, reduced motion and interactive states in addition to the approved screenshots.

## Runtime and artwork

The browser entry shares one page-lifetime abort signal with the interaction controllers. A real page teardown stops the controllers and disposes the painting and lower sky. A back-forward-cache transition suspends the existing renderers and resumes them when the cached page is restored. Dialog state, the page lifecycle and the system motion preference all feed the motion decision.

[The painting renderer](../src/sky/painting.ts) follows the responsive poster selection and uses WebGL where initialization succeeds. Canvas 2D is the first fallback. The original poster stays available when animated rendering is unavailable. Visibility, texture changes and WebGL context-loss handling are explicit. [The lower sky](../src/sky/night.ts) owns its independent Canvas 2D frame loop and a static fallback.

For a stopped or missing renderer, inspect the painting’s `data-painting-renderer` and `data-motion` attributes, the page’s `motion-off` state, the system media query and whether a modal is open. Test reduced motion and a missing graphics context through the same page entry. For modal problems, check the opener, the restored focus, and the native `open` state. [Native dialog controller](../src/browser/dialogs.ts) · [Renderer lifecycle tests](../tests/e2e/renderer-lifecycle.spec.ts)
