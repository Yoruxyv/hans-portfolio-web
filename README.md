# A Living Starry Night

This is my interactive developer portfolio, inspired by Vincent van Gogh’s _The Starry Night_.

**[Visit the village at yoruxyv.dev](https://yoruxyv.dev/)**

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/showcase/living-painting.webp">
    <img src="docs/assets/starry-night-hero.webp" alt="Hans Valerie’s portfolio beside the swirling blue sky and lit village of Vincent van Gogh’s The Starry Night">
  </picture>
</p>

You can go straight to my projects, or stay a while in the painting. A few windows are still lit.

## An interactive painting

Move slowly across the sky. The cypress and the distant hills shift at different depths, and light follows the brushstrokes around the moon.

The page chooses a painting sized for your screen. WebGL uses a depth map to move it, with Canvas 2D and finally the still painting as fallbacks. The windows are buttons you can reach by keyboard, mouse or touch. You can pause the motion, and the site respects your device’s reduced motion setting.

## The Village After Dark

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/showcase/star-nursery.webp">
    <img src="docs/assets/showcase/star-nursery-still.webp" alt="A golden star gathers in a field of dust, then rises from a village window into the painted sky.">
  </picture>
</p>

<p align="center">
  <strong>Star Nursery</strong><br>
  A handful of dust draws together. Let go, and a new star finds its way home.
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/showcase/midnight-visitor.webp">
    <img src="docs/assets/showcase/midnight-visitor-still.webp" alt="A black and white kitten leans into a stroke and closes its eyes by a lamplit window.">
  </picture>
</p>

<p align="center">
  <strong>Midnight Visitor</strong><br>
  A moth has the kitten’s full attention. A stroke between the ears earns a slow blink.
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/showcase/moonkeeper.webp">
    <img src="docs/assets/showcase/moonkeeper-still.webp" alt="The moon covers the sun above a mountain lake. A golden koi rises out of the dark reflection.">
  </picture>
</p>

<p align="center">
  <strong>Moonkeeper</strong><br>
  As the last sliver of sunlight disappears, something stirs in the lake.
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/showcase/what-the-wind-kept.webp">
    <img src="docs/assets/showcase/what-the-wind-kept-still.webp" alt="Five painted glass bells swing in succession as blossoms and autumn leaves pass behind them.">
  </picture>
</p>

<p align="center">
  <strong>What the Wind Kept</strong><br>
  Brush across the glass bells. For a moment, several seasons share the same breeze.
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/showcase/the-sea-between-stops.webp">
    <img src="docs/assets/showcase/the-sea-between-stops-still.webp" alt="A line drawn on a rainy train window opens a patch of daylight over the moving coast and a flock of birds.">
  </picture>
</p>

<p align="center">
  <strong>The Sea Between Stops</strong><br>
  The lighthouse slips past. A line on the wet glass lets another hour of the day shine through.
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/showcase/celestial-atlas.webp">
    <img src="docs/assets/showcase/celestial-atlas-still.webp" alt="A blue book opens to an illustration of the star just released. A page turns to a sketch of a koi.">
  </picture>
</p>

<p align="center">
  <strong>Celestial Atlas</strong><br>
  The star you sent away has a page of its own. Turn the leaf and look for what’s still missing.
</p>

## Beyond the painting

Scroll down to the projects and the sky comes with you. A planet sometimes drifts into the space above the first heading. On another night you might catch a glint of wings.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/showcase/wandering-planet.webp">
    <img src="docs/assets/showcase/wandering-planet-still.webp" alt="A striped planet drifts above the projects heading as its gold rings turn into alignment.">
  </picture>
</p>

The Atlas keeps a record of discoveries in this browser. Come back to the village and open it again after a walk through the lower sky.

## Sound of the Night

The village starts quiet. [Turn on the waveform at the lower right of the painting](https://yoruxyv.dev/) to listen.

_Where the River Keeps the Sky_ fades into _Two Windows Away_, then _The Far Side of Blue_ leads back to the river. These three original, AI-assisted compositions form the portfolio’s ambient soundtrack. The music continues underneath each visit, dipping to leave room for sounds close at hand.

I’ve paired the memories in two village windows with songs by Yorushika (ヨルシカ). In _What the Wind Kept_, the glass bells carry the seasons from cherry blossoms to snow. A pressed petal still marks a page in a yearbook. In _The Sea Between Stops_, rain on the glass brings back a coastal train ride and someone who always saved me the window seat.

Each listening invitation credits n-buna for the words and music and links to one of Yorushika’s original releases. The site doesn’t bundle those recordings, lyrics or translations.

Web Audio gives the glass bells their voices and the Atlas its rustle. The kitten’s trill, rain on glass and the rhythm of the rails come from separately credited CC0 recordings. [Music and effects](docs/provenance/sound-of-the-night.md) · [Wind recordings](docs/provenance/wind-recordings.md) · [Train recordings](docs/provenance/train-recordings.md)

## The engineering behind the experience

- **One window at a time.** Astro builds static pages in English, Indonesian and Simplified Chinese. Each experience owns its markup, styles and TypeScript and loads independently. [Feature boundaries](docs/architecture/boundaries.md)
- **A visit has an end.** The loader verifies scene fragments and textures before use. Closing a window cancels pending requests, releases drawing resources and returns focus. Reopening can reuse verified assets. [Rendering and lifecycle](docs/architecture/sky.md)
- **A budget for the sky.** The painting can lower its resolution and frame rate on software renderers. Checks account for initial downloads, deferred experiences and the pixels allocated to canvas backing stores. [Performance engineering](docs/engineering/performance-engineering.md)
- **Checks across browsers.** Distributed Playwright jobs exercise interaction, keyboard access and fallbacks. Visual regression tests compare pinned scenes. Release checks verify deployed files before promotion. [Verification and release](docs/operations/verification-and-release.md)

## Projects and open source

I’m [Hans Valerie](https://github.com/Yoruxyv), a developer in Indonesia. I like to keep the questions behind a project close to the code and tests that helped answer them.

- [Tachyron](https://github.com/Yoruxyv/tachyron) explores how worker counts affect image processing. [Benchmark evidence](https://github.com/Yoruxyv/tachyron/blob/4179664eda4681d7ee42cc8ba163b73aafaac71c/docs/evidence/cross-device-benchmark/README.md)
- [Semantix](https://github.com/Yoruxyv/semantix) is my Python library for reusing cached responses to similar prompts.
- [RepoDitor](https://github.com/Yoruxyv/RepoDitor) is a Windows editor for local R.E.P.O. saves, with validation and backups.
- [PanganKita](https://github.com/PanganKita-Labs/android) is a Flutter team prototype I worked on for finding surplus food nearby in Indonesia.

My [contribution archive](https://yoruxyv.dev/#contributions) links back to merged pull requests for code, documentation and Indonesian localization.

## Run it locally

Use the Node.js version in [`.nvmrc`](.nvmrc) and npm.

```sh
npm ci
npm run dev
```

The dev server uses bundled data by default. For a static preview, run `npm run build` followed by `npm run preview`.

[Documentation index](docs/README.md) · [Subsystem map](docs/architecture/subsystems.md) · [Live data and preview commands](docs/engineering/content-and-sync.md#local-preview-commands) · [Development and tests](docs/engineering/development.md) · [Gallery captures and credits](docs/assets/showcase/README.md)

## Reuse and feedback

I share the original software and design implementation under [AGPL-3.0-only](LICENSE) with the [Section 7 attribution and origin terms](NOTICE) for the marked files. Preserve the required notices and provide corresponding source where required. Use your own identity, writing, photos and branding. See the [licensing scope](docs/licensing.md), [third-party notices](THIRD_PARTY_NOTICES.md) and [customization guide](docs/engineering/content-and-sync.md#change-the-portfolio).

For bugs, corrections or suggestions, **[open a GitHub Issue](https://github.com/Yoruxyv/hans-portfolio-web/issues)**. I maintain this personal portfolio myself. Only I open pull requests here. See [how to report a problem](CONTRIBUTING.md) for what to include.

Please [report security vulnerabilities privately](SECURITY.md).
