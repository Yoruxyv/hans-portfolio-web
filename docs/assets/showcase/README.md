# Capturing A Living Starry Night

The eight animated previews show the English portfolio at [E8.6](https://github.com/Yoruxyv/hans-portfolio-web/tree/b6ad696e9e79af8632e3123cdd6c0a3c64424e1a). They belong to the [repository README](../../../README.md). The website loads its own artwork and scene resources.

## The takes

Playwright drove Chromium 159 against the local static build with motion enabled. A pointer moved across the WebGL painting and clicked the painted windows. Each scene take starts after the golden fairy arrives. The release from the Nursery runs back into the painting. The Atlas visit followed a real star release in the same tab. Scrolling to the projects brought the planet into view.

Chromium recorded timestamped JPEG frames at quality 98 with hardware acceleration and a device pixel ratio of 1. The viewport was 1280 × 800 for the painting, 1100 × 740 for the village and 1366 × 680 for the planet. The painting, Nursery, bells and train ran in a 144 Hz browser. The other four scenes ran in Chromium’s 60 Hz headless shell.

Each preview follows one continuous take at its original speed. For the painting, I counted changes in the painted sky so a moving pointer alone wouldn’t add frames. For the Nursery, I sampled the latest available image at 60 Hz. The other cuts follow the compositor timestamps. Sharp cropped and resized the frames, then encoded looping WebPs with smart chroma subsampling and effort 5. There are no interpolated or duplicated frames. A page turn or an eclipse has a visible cut when the loop starts over.

## Media for review

Open a title for the animation or choose its still. The README keeps the existing desktop capture and [seven stills from the earlier takes](https://github.com/Yoruxyv/hans-portfolio-web/tree/3570fa05b591d18b6ce98eca1ead41776d666e8c/docs/assets/showcase) for reduced motion. The captions also work without images.

| Take                                                | Pixels    | Seconds | Avg FPS | Frames | WebP bytes |                                Still bytes | Quality |
| --------------------------------------------------- | --------- | ------: | ------: | -----: | ---------: | -----------------------------------------: | ------: |
| [Living painting](living-painting.webp)             | 960 × 546 |    4.00 |   36.00 |    144 |  5,397,052 |       [198,450](../starry-night-hero.webp) |      80 |
| [Star Nursery](star-nursery.webp)                   | 560 × 377 |    6.40 |   53.28 |    341 |  1,602,118 |          [12,292](star-nursery-still.webp) |      80 |
| [Midnight Visitor](midnight-visitor.webp)           | 560 × 350 |    3.50 |   60.00 |    210 |  1,074,278 |      [34,476](midnight-visitor-still.webp) |      78 |
| [Moonkeeper](moonkeeper.webp)                       | 560 × 350 |    4.00 |   59.75 |    239 |  2,576,274 |            [27,724](moonkeeper-still.webp) |      81 |
| [What the Wind Kept](what-the-wind-kept.webp)       | 560 × 360 |    3.75 |   36.27 |    136 |  2,142,972 |    [48,702](what-the-wind-kept-still.webp) |      75 |
| [The Sea Between Stops](the-sea-between-stops.webp) | 560 × 360 |    3.75 |   35.73 |    134 |  1,845,628 | [42,482](the-sea-between-stops-still.webp) |      75 |
| [Celestial Atlas](celestial-atlas.webp)             | 560 × 350 |    3.80 |   34.21 |    130 |    742,272 |       [19,814](celestial-atlas-still.webp) |      79 |
| [Wandering planet](wandering-planet.webp)           | 656 × 216 |    3.75 |   59.20 |    222 |    916,266 |      [16,272](wandering-planet-still.webp) |      78 |

Average FPS divides the encoded frame count by the sum of the WebP frame durations in seconds. It includes pauses. Quality is the WebP encoder setting. Playback also depends on the browser and device.

- **Living painting.** The WebGL renderer targets 30 FPS, rising to 45 while the pointer moves. The sky changed 144 times in four seconds on this display.
- **Star Nursery.** The flight reaches 60 FPS. The capture includes a 267 ms gap at release and a slower stretch over the painting. WebP combined two nearly identical frames near the end and kept their display time.
- **Midnight Visitor, Moonkeeper and wandering planet.** Each frame lasts 16 or 17 ms throughout the kitten’s blink and the rest of its loop. The eclipse has one 33 ms interval. The planet has one 33 ms and one 50 ms interval.
- **What the Wind Kept and The Sea Between Stops.** The bells wait more than 22 ms between draws and the train waits more than 21 ms. Most frames in both takes last 27 or 28 ms. One train frame lasts 55 ms.
- **Celestial Atlas.** The page turns reach 60 FPS. The cover stays still for 502 ms and the last spread for 965 ms.

The eight animations total **16,296,860 bytes**. The seven village and planet stills add 201,762 bytes. With the existing 198,450-byte hero, these previews use 16,697,072 bytes.

## Portfolio stills

I captured the English site from a local release build of this Colophon change with Playwright and Chromium 159. The build used the portfolio’s December 15, 2026 GitHub snapshots for the profile, activity and contributions. Counts, the avatar and merged changes reflect that visit. The [project evidence](../../provenance/evidence-and-credits.md) explains the source of the Tachyron measurements.

The viewport was 1000 × 1250 CSS pixels at a device pixel ratio of 1.5 with motion enabled. I scrolled to each section, waited for the page to settle and captured the rendered content as PNG. The last two frames show the bottom of the page before and after clicking Colophon. I cropped to the section edges or the dialog with a small margin. Sharp resized the crops to 496 pixels wide and encoded single-frame WebP at quality 74, effort 6 with smart chroma subsampling.

| View                                | Pixels    | WebP bytes |
| ----------------------------------- | --------- | ---------: |
| [Projects](projects.webp)           | 496 × 426 |     15,150 |
| [Recent activity](activity.webp)    | 496 × 176 |      7,182 |
| [Contributions](contributions.webp) | 496 × 292 |     14,210 |
| [About](about.webp)                 | 496 × 293 |     16,184 |
| [Quote and footer](footer.webp)     | 496 × 322 |      8,192 |
| [Colophon](colophon.webp)           | 496 × 361 |     18,782 |

The six stills add **79,700 bytes**. Together the gallery uses **16,776,772 of 16,777,216 bytes** in the 16 MiB README media budget. The captures stay under `docs/assets/` and are excluded from the website build.

## Credits

These composite captures retain the rights and exclusions of the material shown. Vincent van Gogh’s _The Starry Night_ (1889) appears through the credited public-domain reproduction. The portfolio’s identity, editorial content, composite previews, fonts, marks and other separately credited material remain outside the software grant. Song titles and artist names appear as displayed in the scenes. No audio is included.

[Artwork and asset credits](../../provenance/evidence-and-credits.md) · [Village artwork](../../provenance/village-after-dark-art.md) · [Licensing scope](../../licensing.md) · [Third-party notices](../../../THIRD_PARTY_NOTICES.md)
