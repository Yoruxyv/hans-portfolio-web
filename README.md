<h1 align="center">Hi, I’m Hans Valerie</h1>

<p align="center">
  I build developer tools and contribute to open source from Indonesia.
  This is my portfolio, set against Vincent van Gogh’s <em>The Starry Night</em>.
</p>

<p align="center">
  <a href="https://yoruxyv.dev/">Portfolio</a> ·
  <a href="https://github.com/Yoruxyv">@Yoruxyv on GitHub</a>
</p>

![The desktop portfolio opens on Hans Valerie’s introduction against Van Gogh’s The Starry Night](docs/assets/starry-night-hero.webp)

## What I’m building

I learn by making things. I built this site to share the questions behind my projects, what I tried, and the code or tests I used to check the result.

- [Tachyron](https://github.com/Yoruxyv/tachyron) is where I explore how worker counts affect image processing. I keep the measurements and output checks with the project so anyone can inspect them. [Benchmark evidence](https://github.com/Yoruxyv/tachyron/blob/4179664eda4681d7ee42cc8ba163b73aafaac71c/docs/evidence/cross-device-benchmark/README.md)
- [Semantix](https://github.com/Yoruxyv/semantix) is my Python library for reusing cached responses to similar prompts.
- [RepoDitor](https://github.com/Yoruxyv/RepoDitor) is a Windows editor I built for local R.E.P.O. saves, with validation and backups.
- [PanganKita](https://github.com/PanganKita-Labs/android) is a Flutter team prototype I worked on for finding surplus food nearby in Indonesia.

I also keep an archive of my open-source contributions, from code and documentation to Indonesian localization. Selected entries link back to the merged pull requests and show the work behind them.

## Run it locally

Use the Node.js version in [`.nvmrc`](.nvmrc), then run:

```sh
npm ci
npm run dev
```

The dev server uses bundled data by default. The [subsystem map](docs/architecture/subsystems.md) explains how the site works. See the [documentation index](docs/README.md) for the full guides, including [live data and preview commands](docs/engineering/content-and-sync.md#local-preview-commands) and [verification and release](docs/operations/verification-and-release.md).

## Reuse and feedback

I share the original software and design implementation under [AGPL-3.0-only](LICENSE) with the [Section 7 attribution and origin terms](NOTICE). If you adapt the site, use your own identity, writing, photos, and branding. See the [licensing scope](docs/licensing.md), [third-party notices](THIRD_PARTY_NOTICES.md), and [customization guide](docs/engineering/content-and-sync.md#change-the-portfolio).

If you run into a problem, spot a mistake or have a suggestion, please **[open a GitHub Issue](https://github.com/Yoruxyv/hans-portfolio-web/issues)**. I maintain this personal portfolio myself and don’t accept pull requests from others. See [how to report a problem](CONTRIBUTING.md) for what to include.

Please [report security vulnerabilities privately](SECURITY.md).
