# E8-A activation measurements

14 December 2026 · Local production builds based on `58e03e304446d581ffda4b940ac86c713bfb3da7`. Both comparisons used real pointer clicks on the English village with motion enabled and hardware-accelerated AMD Radeon graphics via ANGLE D3D11. Ready means the loader cleared the status after scene setup. A frame can reach the display later.

## Request scheduling and starlight

The first comparison measured the original build against parallel resource requests, batched Train painting and adaptive starlight, before the final Train refinements. Chromium 159 ran at 1440 × 960, DPR 1. Throttling started after the painting settled. Each row shows medians of three fresh contexts and their same-document reopens at 80 ms latency and 10 Mbps.

| Experience | Click to ready, cold (ms) | Click to ready, warm (ms) | Longest callback gap, cold (ms) | Longest callback gap, warm (ms) |
| ---------- | ------------------------: | ------------------------: | ------------------------------: | ------------------------------: |
| Train      |             302.8 → 210.1 |               67.9 → 67.5 |                         83 → 33 |                         62 → 31 |
| Moonkeeper |             294.9 → 216.5 |               30.8 → 35.5 |                         22 → 16 |                         10 → 10 |
| Wind       |             490.5 → 401.6 |               62.1 → 68.2 |                         14 → 29 |                         11 → 14 |

The last independent request started about 7–8 ms after activation, previously 108–123 ms. The gap columns measure the longest animation callback interval overlapping the first 460 ms of each visit. Train produced a task of at least 50 ms on 10 of 10 original visits and none of the 10 batched visits.

The exposure sample also included one local pair and one cold visit at each slower profile (160 ms at 4 Mbps and 240 ms at 1.6 Mbps) per scene. Of 18 cold visits, 4 originally exceeded 600 ms and showed loading. With parallel requests and batching, 3 exceeded 600 ms. With adaptive flight, those 3 still exceeded 600 ms but only Wind on the slowest profile showed loading. Total sampled exposure fell from 2,100 to 508 ms. No warm visit showed loading. These scenarios do not estimate production traffic frequency.

Wind and Moonkeeper can continue the original gold arc if resources are pending at 368 ms. Clearing the status immediately restores the original reveal clock. The ordinary flight lasts 460 ms and continuation ends by 1,200 ms. A late stylesheet can miss the fork. Keyboard activation and reduced motion skip the flight.

## Train artwork reuse

The second comparison used the refined E8-A Train build as the control. Both builds used the same 460 ms flight and yielded between groups of seeded strokes. The change under test was reuse of lossless artwork on a matching reopen. Chrome 153 ran maximized on a 1920 × 1080, 144 Hz display at 125% scaling, with a 1536 × 730 CSS viewport, DPR 1.25 and local delivery.

The trace started before pointer-down and continued through full opacity, stable animation and an interaction check. Frames count distinct full or partial presentations reported by Chrome's page renderer during the flight. A partial update may leave a main-thread animation unchanged. Peak gaps include intervals starting between the click and flight end, even if the next frame arrived later. These are browser timestamps. The earlier Chromium callback measurements use a different metric.

| Median                                                   | Control cold | Reuse cold | Control reopen | Reuse reopen |
| -------------------------------------------------------- | -----------: | ---------: | -------------: | -----------: |
| Click to ready (ms)                                      |        189.7 |      206.7 |          163.3 |         39.8 |
| Presented frames                                         |           31 |         36 |           37.5 |           63 |
| Full updates                                             |           30 |         34 |           36.5 |         62.5 |
| Peak gap before positive opacity, from pointer-down (ms) |         41.7 |       27.8 |           41.7 |         13.9 |
| Peak gap through flight (ms)                             |         55.6 |       41.8 |           41.7 |         14.0 |
| Gaps over 20 ms through flight                           |            7 |          8 |              6 |            0 |
| Settled update interval (ms)                             |         27.7 |       27.8 |           27.8 |         27.8 |

Each row below pairs a fresh context with its reopen after dismissal. A and B were separate browser processes with reversed build order. The cold medians exclude each process's first activation (A0 and B0). Reopen medians include all four samples per build. Cold ranges overlap. Only the reopen improvement was consistent.

| Run | Build   | Cold frames | Cold peak (ms) | Reopen frames | Reopen peak (ms) |
| --- | ------- | ----------: | -------------: | ------------: | ---------------: |
| A0  | Control |          10 |          520.9 |            41 |             41.7 |
| A1  | Reuse   |          37 |           41.8 |            61 |             20.8 |
| A2  | Control |          31 |           55.6 |            34 |             41.7 |
| A3  | Reuse   |          33 |           62.5 |            64 |             13.9 |
| B0  | Reuse   |          13 |          208.3 |            63 |             14.0 |
| B1  | Control |          17 |           76.4 |            19 |            104.0 |
| B2  | Reuse   |          36 |           41.6 |            63 |             13.9 |
| B3  | Control |          47 |           34.7 |            47 |             34.7 |

All five cold requests started within 1.2 ms of one another. Reopens made zero requests. The glass passed hit testing and the pause control responded on every visit. With motion reduced, the initial and restored window matched pixel for pixel in the reuse build on desktop and at 390 × 844, DPR 2. Separate GPU renders varied slightly, including repeated draws of the control. With fixed CPU readback settings, both builds matched on reopen at both sizes for the initial scene and all four stops.

## E8-B follow-up findings

The [E8-B engineering report](performance-engineering.md) compares these findings with the subsequent release and records unresolved graphics stalls.

- **First-use GPU stalls.** The first Train flight in each fresh Chrome process still had a large gap. One sample per build cannot establish a cold improvement. In a separate control trace a 166.7 ms gap preceded positive opacity and a 305.6 ms gap overlapped the reveal. GPU raster work coincided with the stalls while the longest renderer main-thread task took 14.4 ms. Midnight Visitor also showed a 411 ms compositor draw gap in an earlier fresh Chromium process, despite readiness at 142 ms. Its SVG room and moving vectors do not use Train's canvas sheets. Separate process startup from fresh-page and repeat visits when assessing both scenes.
- **Cache lifetime and dismissal cost.** Train keeps encoded sheets for one CSS width, height and effective pixel ratio in the current document. Reloading, a different size or density, an evicted initial coast, an unfinished encode or a failed decode can require fresh drawing. A quick reopen uses whatever sheets are available. The measured set occupied about 1.63 MB encoded. Median close-event work after a cold visit rose from 0.7 to 12.4 ms as encoding started. After a cache hit it took 0.3 ms. Include first dismissal and size changes in the next frame review.
- **Wind frame pacing.** Earlier texture delivery brought first paint into the flight. The median worst cold callback gap rose from 14 to 29 ms during the flight and from 21 to 29 ms over the first 600 ms. Warm flight gaps rose from 11 to 14 ms. Compare presented frames around first paint alongside readiness and loading exposure in E8-B.

The [release budgets](../operations/verification-and-release.md#delivery-budgets) stayed unchanged. The final build used 11,250 of 11,264 Brotli JS bytes and 26,547 of 26,624 decoded JS bytes for Train. Entry JS used 12,279 of 12,288 Brotli bytes and CSS used 16,381 of 16,384. The [activation tests](../../tests/e2e/sky/village/activation.spec.ts) cover resource scheduling, interrupted setup, cache recovery and adaptive flight. The [traffic tests](../../tests/e2e/performance/performance.spec.ts) wait for a completed Train visit before checking reuse.
