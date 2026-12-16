# Midnight Visitor rendering cost

16 December 2026 · E8-C · [Baseline after the Colophon merge](https://github.com/Yoruxyv/yoruxyv-portfolio-web/commit/c4078392e263690da6d61144317ff72f963269c7) · [Earlier rendering study](performance-engineering.md)

An SVG change inside the kitten's room made Chrome reconsider text throughout the portfolio. The [moth trail](../../src/sky/visitor/visitor-art.ts) adds and removes individual lights. While the [Visitor stylesheet](../../src/sky/visitor/visitor.css) was loaded, the invalidation set for `:has()` included the tag names `span` and `use`. In one 420 ms recording, five changes produced 1,375 span matches, including 185 matches on contribution identifiers.

The focus hints, story lines and wing instances now have their own classes. In a second recording, seven changes produced 42 matches, all six spans local to the scene each time. This narrows the set of elements Chrome checks as the trail changes. Other loaded styles and other browsers can produce different sets.

## Interaction measurements

Use two offline release builds, the [static server](../../scripts/build/static-server.ts) and the [E8-B desktop and mobile profiles](performance-engineering.md#comparison-design). The local machine ran Windows 11 on a Ryzen 9 5900HX with AMD Radeon Graphics, ANGLE D3D11 acceleration, a 144 Hz display, Node 24.18.0 and headless Chrome 153.0.8010.48.

Alternate build order after one warm-up per build and profile. For each fresh context, wait for network idle plus 300 ms, click the moving window and allow 1.1 seconds from click. Focus the field and press Left, Enter, Right, Space, Up, Enter, Down and Right with 325 ms between presses. Compare CDP Performance duration deltas across these eight inputs. Dismiss and reopen after 360 ms. The probes seeded the motion model identically at each click. Frame scheduling still changes the number of particles.

| Median per visit in ms          | Desktop, five pairs | Emulated mobile, four pairs |
| ------------------------------- | ------------------: | --------------------------: |
| Style recalculation during play |       267.0 → 188.1 |             1,032.4 → 925.1 |
| Renderer task time during play  |       700.9 → 634.3 |           2,514.1 → 2,632.3 |
| Cold click to ready             |       147.8 → 151.7 |               353.6 → 336.5 |
| Reopen click to ready           |         21.4 → 21.7 |                 89.8 → 94.3 |

Style time decreased in all nine pairs. Desktop savings ranged from 5.6 to 132.2 ms, mobile from 56.4 to 196.8 ms. Total task time varied in both directions, especially with CPU throttling. One mobile reopen took 260 ms. These samples support a style cost reduction. They do not establish a general speedup, reduced GPU time or faster activation.

In three additional desktop pairs recorded without network shaping, the median number of elements reported across style updates during play fell from 30,921 to 9,033. The median of the three per-visit 95th-percentile presentation intervals was 20.9 → 21.0 ms.

The longest cold animation callback gap increased in all five desktop pairs. Four follow-up trace pairs under the same network limits showed longer presentation gaps in two pairs and shorter gaps in two. The longest interval starting within 600 ms of the click ranged from 48.8 to 97.2 ms before and 34.6 to 76.3 ms after. First-use raster stalls still affected both builds. Chrome's presentation timestamps describe the compositor pipeline, with no measurement of physical display output.

## Preservation and stopping point

A trial retaining inactive SVG instances reduced style work but worsened the 99th-percentile presentation interval in three of four desktop pairs. The original particle lifecycle remains. No script, animation clock, path, artwork, recording or resource budget changed. Only the three HTML documents, three fingerprinted Visitor fragments and the Visitor stylesheet differed in the release inventory. The largest localized Visitor transfer grew from 14,821 to 14,833 Brotli bytes. Reopens requested no resources.

The [Visitor tests](../../tests/e2e/sky/experiences/visitor.spec.ts) cover hint changes with keyboard focus, wing motion, story transitions, pause, suspension, dismissal, integrity failure and cancellation. With a fixed 16 ms clock, 402 sampled motion states matched. Partial rasterization produced some pixel differences even between baseline runs. With full software rasterization, all 16 desktop and phone-sized captures matched exactly. Check the reveal and interaction on physical hardware during independent review. The local mobile results use emulation.
