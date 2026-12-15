# E8-B performance engineering

15 December 2026 · [Base acab88f](https://github.com/Yoruxyv/hans-portfolio-web/commit/acab88fff4493e7eb1026aa639df0b233169e544) · [Previous activation study](experience-activation.md) · [Delivery and ownership rules](../operations/verification-and-release.md#delivery-budgets)

## What changed for a visitor

The Sea Between Stops became ready **65 ms earlier** on the median desktop cold open. Wind spent **44% less time in style recalculation** during activation. Three reduced-motion scenes now paint once at their initial size. Browsers reporting no Opus playback skip the soundtrack transfer and retain foreground effects. Failed crossfade restoration no longer issues an immediate second request for the same track.

Initial loading was essentially flat in the desktop sample. First-use graphics stalls remain, especially on Train and Midnight Visitor. The data do not establish a universal frame-rate improvement. The original assets, reveal timing, sound design, keyboard access, personal note, Atlas criteria and delivery limits are unchanged.

## Comparison design

The baseline includes [Sound of the Night](https://github.com/Yoruxyv/hans-portfolio-web/pull/61), the [verification pipeline changes](https://github.com/Yoruxyv/hans-portfolio-web/pull/63) and the subsequent mobile and focus fixes. This study keeps the on-selection delivery boundary from [the Nursery work](https://github.com/Yoruxyv/hans-portfolio-web/pull/48), the poster-first WebGL path and E8-A's cancellable batches, parallel requests and bounded Train snapshots.

- Windows, Node 24.18.0 locally, Astro release builds with the same offline content, the repository's loopback static server with gzip and a saved copy of the base release. Hosted verification pins Node 24.23.0. The source link and generated asset names can change compressed totals even where the source module is unchanged.
- Playwright drove headless Chrome 153.0.8010.48 with GPU enabled. CDP reported AMD Radeon Graphics via ANGLE D3D11, hardware rasterization, 2D canvas, compositing and WebGL. The observed callback interval at full speed was about 6.94 ms. No physical display, battery, thermal or device-wide GPU utilization measurement is implied.
- Desktop used 1440 × 960 at DPR 1, 80 ms latency and 10 Mbps. For each build, three rounds opened Train, Visitor, Wind, Moonkeeper, Nursery and Atlas in order, each in a new browser context. Each cold visit has one same-document reopen after dismissal. The first round includes first-use costs in the Chrome process. Separate music and mobile runs used one pair per scene. Mobile emulated touch at 390 × 844, DPR 2, 4× CPU slowdown, 160 ms latency and 4 Mbps. Network shaping started before navigation. These are local scenarios, with no claim about field percentiles or physical phones.
- After network idle and another 300 ms, a real mouse click hit the moving button's center. Click-to-ready runs from capture to the status clearing after mount. Each visit ran for at least 1.1 seconds from click and 240 ms after readiness. The worst callback gap covers intervals intersecting the first 600 ms, including a delayed callback beyond the boundary. CDP renderer timings and observed long tasks cover the whole visit through sampling, before Escape. A separate trace uses browser-reported presentations. CSS opacity, callback delivery, media playback and presentation are different clocks.
- Browser probes timed bitmap creation and canvas encoding calls, counted image draws and recorded resource, paint, layout-shift, interaction and long-task entries. Instrumentation was matched. Values below are medians unless explicitly a single sample or a count. Small differences, especially in unmodified scenes, are sensitive to order and scheduling.

The full scene matrix ran before one final Train scheduling adjustment. Only Train changed after that run. The Train rows below use the reprofiled release under the same settings. Page-entry timing uses the original full matrix, while byte counts use the final build. Follow-up probes and outliers are recorded separately. Each release was tested against the same saved base.

## Page entry and delivery

| Navigation metric                                | Desktop base → E8-B | Emulated mobile base → E8-B |
| ------------------------------------------------ | ------------------: | --------------------------: |
| FCP (ms)                                         |           426 → 432 |               1,296 → 1,236 |
| LCP (ms)                                         |           668 → 670 |               1,296 → 1,236 |
| Largest observed pre-click layout shift sum      | 0.000195 → 0.000195 |                       0 → 0 |
| Script time before activation (ms)               |         37.9 → 39.0 |               174.6 → 162.9 |
| Layout time before activation (ms)               |       141.6 → 146.0 |               640.4 → 616.8 |
| Startup long tasks across all navigations        |     19 → 21 over 18 |              15 → 13 over 6 |
| Encoded automatic bodies, including HTML (bytes) |   541,533 → 541,534 |           375,411 → 375,412 |

The responsive AVIF was the LCP element. Desktop chose 1,440 px (402,084 bytes) and mobile chose 1,080 px (235,962 bytes). Both requested the selected painting early at high priority, the stylesheet at very high priority and Manrope at low priority. The shader and depth mask followed poster decode and a paint opportunity. No duplicate painting, speculative scene or automatic recording was needed on clean entry. The hero inventory is 786,702 of 788,480 bytes, fonts 68,004 of 75,776 and lazy images 1,343,810 of 1,392,640. The artwork and recordings were kept byte-for-byte. Re-encoding already lossy sources or reducing texture resolution has no established fidelity-preserving benefit.

Three production HEAD requests returned 200 and Vercel cache hits. The homepage used gzip. HTML and the unversioned 1,440 px AVIF required revalidation. The fingerprinted River Ogg had a one-year immutable lifetime. The deployment config also makes fingerprinted scripts, styles, localized fragments and textures immutable. An immutable lifetime for an unversioned poster would risk stale artwork. Local transfer sizes use the preview server's encoding and omit headers.

One additional startup trace per profile found the longest layout at 108 → 108 ms desktop and 426 → 428 ms mobile, with repeated inline text shaping. HTML parsing totaled 8 → 5 and 28 → 31 ms respectively. The parser's script execution span was 13 → 13 and 60 → 61 ms. Recorded module compilation was below 1 ms in each trace, with no isolated evaluation event. Nested spans cannot be added. The page already defers unfiltered narrow archive lists. Extending estimated heights to the wide grid risks inaccurate anchors and scroll restoration. Hiding content until scrolling would move the work into navigation. No initial module, layer, font preload or animation was added.

## All six windows

Times in ms. Audio was off for this desktop matrix. Last response includes the slowest independent request on a cold visit.

| Window     |    Cold ready | Reopen ready | Cold last response | Worst cold callback gap | Worst reopen gap |
| ---------- | ------------: | -----------: | -----------------: | ----------------------: | ---------------: |
| Train      | 265.1 → 199.7 |  36.0 → 33.3 |      122.6 → 122.5 |           111.1 → 104.1 |        7.5 → 7.2 |
| Visitor    | 142.3 → 135.0 |  13.5 → 13.9 |      130.3 → 122.4 |             41.6 → 48.6 |       7.1 → 13.8 |
| Wind       | 405.6 → 402.6 |  69.5 → 67.8 |      331.0 → 331.6 |             20.8 → 20.8 |        7.1 → 7.1 |
| Moonkeeper | 214.2 → 211.7 |  35.4 → 33.2 |      164.4 → 177.3 |              7.1 → 13.9 |        7.1 → 7.1 |
| Nursery    | 135.5 → 125.4 |  10.9 → 12.2 |      128.4 → 116.6 |              20.9 → 7.1 |        7.1 → 7.2 |
| Atlas      | 148.4 → 138.3 |  14.6 → 14.5 |      134.1 → 114.0 |             13.9 → 20.3 |        7.7 → 7.1 |

Reopens made zero resource requests. Median click Event Timing duration was 24 ms on each build. These are lab interactions and do not measure field INP.

One desktop Train reopen took **684 ms**. This one visit produced all three activation long tasks (112, 101 and 110 ms) in the final 36 visits, against zero in the base, and drove the largest event from 48 to 472 ms. Its three snapshot decodes took 344 ms in aggregate. The other two reopens took 33 and 31 ms. The earlier combined build recorded no activation long tasks and its slowest event was 40 ms. The warm path normally yields just once before bitmap restores. The local repeated-visit sample below had five Train reopens between 36 and 53 ms. The isolated slowdown remains unexplained.

### Request scheduling and starlight

The traffic contract explicitly exercises hover and focus before selection and requires zero scene requests. Delay-based hover, keyboard or idle downloads would violate that contract, including for users navigating past a window. The existing loader already starts four to six independent high-priority requests together on selection, shares loaded modules and styles, retains only the verified localized template and compressed texture, and aborts pending verified reads on dismissal. No new traffic, predecode, queue or cache competes with the poster or music. The visit signal, eight-second timeout, failure control and stale-visit checks remain intact.

Only the two textured scenes keep the 368 ms decision point and the bounded 1,200 ms continuation. Readiness immediately restores the ordinary 460 ms clock. Train crossed 600 ms in the original mobile run. Final throttled cold opens took 566, 589 and 606 ms. One marginal overrun does not justify changing the transition for all Train visits. The remaining fresh GPU stalls can occur after readiness, so extending the pending animation would not cover them. Keyboard and reduced-motion visits still skip the flight.

Wind and Moonkeeper repeatedly expanded the same nested CSS calculations into the gold wisp and the two trailing lights. Registering intermediate numbers and lengths lets the browser resolve shared values once. The same expressions remain for engines ignoring registration. Cold style time fell from 123.0 to 69.1 ms for Wind and 69.6 to 51.6 ms for Moonkeeper. Wind's 259,396-byte WebP still dominates its cold transfer. Median bitmap work was 56.2 → 57.7 ms cold and 55.0 → 54.9 ms warm. Moonkeeper's corresponding numbers were 19.5 → 20.0 and 20.5 → 20.0 ms. Holding decoded Wind pixels between visits would retain another 22.36 MB. The bitmap is still closed on dismissal.

### Constrained visits

One pair per scene in each build. The large outliers warrant checking the order and the GPU trace before attributing a change.

| Window     | Cold ready (ms) | Reopen ready (ms) | Cold peak gap (ms) | Reopen peak gap (ms) |
| ---------- | --------------: | ----------------: | -----------------: | -------------------: |
| Train      |       689 → 566 |         220 → 140 |           76 → 208 |              42 → 42 |
| Visitor    |       331 → 363 |          90 → 187 |          486 → 688 |             69 → 167 |
| Wind       |       969 → 873 |         137 → 174 |            76 → 63 |              49 → 42 |
| Moonkeeper |       546 → 495 |         228 → 149 |            90 → 63 |              63 → 49 |
| Nursery    |       288 → 276 |           76 → 67 |          167 → 188 |              56 → 42 |
| Atlas      |       316 → 313 |           68 → 70 |            83 → 76 |              42 → 42 |

Both builds recorded five activation long tasks over 12 mobile visits. Click duration was 80 ms at the median, with a maximum recorded interaction event of 128 ms in both samples. Wind's style time fell from 651 to 417 ms and Moonkeeper's from 303 to 235 ms. The number of callback intervals through Wind's first 600 ms increased from 51 to 76. The constrained case still benefits from adaptive flight.

To check the Visitor outlier, two additional rounds on the first combined build shared a GPU process, alternating which build went first for each scene. Each cell contains both observations in order, base → first candidate, in ms.

| Window  |          Cold ready |        Reopen ready |     Cold peak gap | Reopen peak gap |
| ------- | ------------------: | ------------------: | ----------------: | --------------: |
| Visitor | 307, 297 → 313, 311 |     76, 71 → 75, 77 |  76, 76 → 556, 76 | 56, 56 → 63, 56 |
| Wind    | 936, 929 → 878, 894 | 207, 209 → 140, 149 |   63, 63 → 56, 69 | 49, 49 → 35, 35 |
| Train   | 632, 611 → 525, 520 | 167, 129 → 167, 177 | 63, 62 → 222, 111 | 42, 35 → 42, 42 |

The 187 ms Visitor reopen did not repeat. The first Visitor of the process was again the exception for frames. Wind's constrained readiness improved in both rounds. The earlier Train reveal puts more first-use painting inside the 600 ms measurement.

### Train scheduling follow-up

The first candidate switched exclusively to scheduler continuations after four timers. It reached a median 206 ms cold and 33 ms warm on desktop. On mobile it sometimes crowded out rendering. In a three-way rotation, all three cold visits with continuous scheduler yields had gaps of 104–111 ms starting 335–366 ms after the click. A four-millisecond timer every third continuation reduced these stalls. We then compared that schedule with ordinary zero-delay timers every third turn and with a single scheduler yield every fifth turn. The last option left the most regular opportunities for rendering on the constrained profile without adding an explicit delay.

The final three emulated Train pairs were 566/140, 589/135 and 606/560 ms cold/reopen, with peak cold gaps of 208, 63 and 69 ms. The first large gap started at 599 ms, after readiness. Each cold visit had one long task and no reopen had one. The 560 ms reopen decoded two sheets and saved one on close, consistent with a missing snapshot and procedural fallback. The matrix uses the first pair in line with the original one-pair protocol. Warm results are too variable for a speedup claim.

## Where frames went

Separate local CDP traces ran without network shaping. The first two columns count distinct renderer presentation timestamps in the first 460 ms and the largest interval starting there. The next three are the longest renderer-main and GPU-main trace events and summed raster decoder spans starting in the first 600 ms. All durations are in ms. Threads overlap and other page work is included. The trace overhead and one pair per scene limit inference.

| Window  | Cold presentations | Cold presentation gap |       Main |         GPU | Raster sum | Reopen presentations | Reopen gap |
| ------- | -----------------: | --------------------: | ---------: | ----------: | ---------: | -------------------: | ---------: |
| Train   |              8 → 8 |             264 → 312 | 9.6 → 11.9 | 59.9 → 51.5 |  496 → 491 |              62 → 59 |     7 → 14 |
| Visitor |              4 → 3 |             333 → 354 |  7.8 → 8.5 |   312 → 251 |  441 → 486 |              60 → 63 |    28 → 14 |
| Wind    |            58 → 58 |               42 → 42 |  7.9 → 9.6 | 14.8 → 14.5 |    33 → 31 |              63 → 61 |    14 → 14 |

A faster mount does not guarantee earlier presentation. The first desktop Train callback gap was 444 → 361 ms, while subsequent fresh pages saw 83 and 111 → 104 and 83 ms. Large GPU spans appeared even for Visitor's static SVG room with moving vectors. The renderer stayed responsive during those spans. The evidence does not establish how much is driver initialization versus rasterizing this specific artwork.

- **Train scheduling.** The local cold trace went from 14 pre-ready timer callbacks to twelve. Elapsed time between those callbacks, excluding callback execution, fell from 46 to 17 ms. These intervals include other work. The renderer can break the nested timer chain every fifth yield while keeping ordinary tasks between scheduler continuations. The two-millisecond budget, timer fallback, decode waits, inert stage, abort checks and ownership of partial surfaces remain. The last desktop response was essentially unchanged.
- **Train drawings.** Reuse a single sparkle path, a per-build droplet glint and gradients under the original transforms. Calculate fixed positions once, skip fully transparent trails and avoid allocating an empty flock every frame. Share math bindings in the existing paint module and use one pointer movement path including the final sample. At desktop size, cold Path2D constructions fell from 829 to 11 and linear gradients from 2,849 to 11. The seeded brush order, hit tests, stroke limits, still mode and cache key remain intact. The synchronous part of cold dismissal snapshot calls totaled 10.5 → 9.1 ms. Reopening decoded three saved sheets in 21.3 → 19.9 ms in aggregate.
- **Wind and Moonkeeper.** An isolated stalled Wind load with the flight paused and scrubbed through the full interval took 477 and 452 → 141 and 128 ms for 240 forced style reads. This stresses expression expansion, independent of network timing. Sampled at 10 ms intervals through 1,200 ms, all 121 phase values matched. The largest serialized coordinate or size difference was 0.01 CSS px. The ordinary desktop flight still showed the same peak Wind gap in the trace. The optimization frees CPU time without delaying texture delivery or changing the particles.
- **Still and suspended scenes.** Wind and Moonkeeper ignore the redundant observer notification when dimensions and pixel density match. Nursery lets the first visibility sync own the initial frame. Resizing a suspended Nursery prepares geometry without painting. In the first 300 ms with reduced motion, visible scene image draws fell from 262 to 131, 204 to 102 and 288 to 144 respectively. Train stayed at four. Real resize still redraws.
- **Atlas and lower sky.** Atlas uses its existing deferred localized content. No change to criteria, achievements or the note. After moving below the poster, 100 scroll steps of 16 px plus 2.5 s at rest produced 5,600 geometry reads on both builds, 16 → 15 layouts taking 2 ms each run in total, 36 → 32 ms in style and 119 → 126 ms in script. The active canvas continued drawing at rest with 26,571 → 26,747 image draws over the whole probe. The existing shared loop, stamp reuse, motion preferences, viewport checks and bounded discovery effects were retained. Caching scroll-dependent geometry across layout changes has little demonstrated upside here.

### Trials left out

Forcing CPU-oriented canvas readback on detached Train sheets raised a development build's median cold time from 202 to 308 ms and warm callback gap from 7 to 21 ms. On the constrained profile, cold readiness went from 547 to 886 ms and cold/reopen long tasks from 1/0 to 4/2. Removing Visitor's stage promotion hint gave a 354 → 375 ms first gap with no consistent win. Neither change ships. The previously rejected independent fairy layer was left alone. A worker renderer or speculative hidden scene would add transfer, memory and teardown costs and still need GPU presentation.

## Sound of the Night

All [18 sound moments and three original compositions](../provenance/sound-of-the-night.md) remain. The score cycles from Where the River Keeps the Sky to Two Windows Away to The Far Side of Blue and back. The approved Opus recordings total 6,738,605 bytes for 508 seconds (about 106 kbps including container overhead). Full-track decoded stereo at 48 kHz and 32-bit samples would take about 195 MB across the three. That is an illustrative cost, not a measurement of the browser's media buffers. Streaming playback from verified compressed blobs avoids an application-owned PCM album. Each track is still verified in full before playback.

One fresh desktop context per window started the waveform, waited for actual playback and another 200 ms, then opened and reopened the scene. Times in ms. Compare with the silent matrix above. The separate sample includes fresh GPU initialization and excludes waiting for the first track from the activation clock.

| Window with music | Cold ready | Reopen ready | Cold peak gap | Reopen peak gap |
| ----------------- | ---------: | -----------: | ------------: | --------------: |
| Train             |  251 → 217 |      39 → 39 |     417 → 361 |           7 → 7 |
| Visitor           |  142 → 127 |      17 → 15 |     382 → 382 |          28 → 7 |
| Wind              |  412 → 392 |      68 → 65 |       28 → 21 |           7 → 7 |
| Moonkeeper        |  221 → 210 |      33 → 31 |        14 → 7 |           7 → 7 |
| Nursery           |  125 → 120 |      12 → 22 |     160 → 160 |           7 → 7 |
| Atlas             |  144 → 131 |      13 → 16 |       69 → 70 |          7 → 14 |

Both runs had zero activation long tasks, 24 ms median click duration and no reopen requests. The median first recording transfer took 1,892 → 1,886 ms. From media element creation to playing took 14 → 16 ms. This interval includes browser buffering and startup. Each run ended with zero outstanding object URLs after mute.

- A forced negative Opus capability result and unsupported playback reduced recording bytes from 2,211,570 to zero. The effects device remains available. A positive capability result still goes through normal verification and playback failure handling.
- With a saved overlap at 164 and 2 seconds and a corrupt second file, requests for Windows fell from two to one before the ordinary retry delay. The verified outgoing track played and looped. A good restore transferred 4,346,783 bytes once and started both playheads about 17 ms apart on either build. One context opened and closed in each case, with no URL left after mute.
- Parallel downloads for a saved overlap could exhaust both 16-second deadlines at once on slow connections. Serial preparation preserves the chance to play a verified outgoing loop. Normal playback still prepares the next file at 22 seconds remaining. The six-second equal-power ramps follow the audio clock. There are at most two active decks. Closing, muting and hiding retain only the intended compressed resources and positions. The waveform, gesture rules, effects overlap limits and separate 0.36 / 0.18 / 0.14 music levels are untouched.
- An explicit Train listening gesture fetched 157,848 and 125,976 bytes for rail and pane. Decode took 16.4 and 10.6 → 15.9 and 10.0 ms, producing 6,331,392 PCM bytes combined. Wind fetched 141,048 bytes for grove and decoded 3,262,464 bytes in 14.3 → 13.7 ms. Both probes closed the context. No blanket warmup or transcoding was introduced.

## Repeated visits and teardown

Six uninterrupted rounds per release used the same document, six scenes per round, Escape 100 ms after observing readiness, a 210 ms close interval and CDP garbage collection. Values are post-collection JS heap bytes. The instrumentation itself keeps growing timing arrays, so small increases cannot be attributed to the application alone.

| Sample              |      Base |      E8-B |
| ------------------- | --------: | --------: |
| Before selection    | 1,278,952 | 1,297,172 |
| After six visits    | 3,185,260 | 3,182,632 |
| After twelve visits | 3,282,540 | 3,292,776 |
| After 36 visits     | 3,440,772 | 3,442,804 |

Both settled at 6,673 DOM nodes and 157 event listeners at the end of rounds two through six, including retained templates. All 36 final samples returned to two canvases. An earlier candidate still had three at the first Nursery close, then two at every subsequent sample. The close timer removes the clone after 160 ms and can run late. JS heap excludes driver allocations and most decoded media. Stable counts bound the observation, without proving absence of all detached objects or long-session leaks.

A second release-only session opened all six windows ten times each while River played continuously. After 60 visits over 110 seconds there were two canvases, 6,682 nodes, 177 listeners and 3,514,696 JS heap bytes after collection. The node and listener counts held steady from round two onward. This check covers concurrent playback and dismissal without forcing media seeks.

The visit owns its animation callbacks, listeners, observer, temporary images and captures. The document owns successfully prepared styles, modules, templates, compressed textures and at most one Train size of lossless sheets. The first-use memory increase buys request-free reopens. Each scene still enforces its canvas allowance. Hidden pages suspend active rendering and release music decks. A language navigation starts a new document with a validated tab-local music position, with no media URLs or audio stored in the bookmark.

## Delivery headroom

Local release checks use Brotli quality 11 per text response. These are inventory costs, distinct from the gzip transfer measurements above. A route pays for its own language. Cold activation includes the shared runtime even though later windows can reuse it.

| Resource                | Base bytes | E8-B bytes |     Limit | Remaining |
| ----------------------- | ---------: | ---------: | --------: | --------: |
| English initial text    |     53,551 |     53,563 |    55,296 |     1,733 |
| Indonesian initial text |     54,531 |     54,616 |    55,296 |       680 |
| Chinese initial text    |     54,725 |     54,743 |    55,296 |       553 |
| Entry JS                |     12,280 |     12,284 |    12,288 |         4 |
| Entry CSS               |     16,363 |     16,363 |    16,384 |        21 |
| Decoded entry JS        |     33,165 |     33,165 |    34,816 |     1,651 |
| Decoded entry CSS       |     80,932 |     80,932 |    81,920 |       988 |
| Lower sky JS            |     20,168 |     20,190 |    20,480 |       290 |
| Train audio JS          |      2,602 |      2,602 |     3,584 |       982 |
| Wind audio JS           |      3,543 |      3,543 |     3,584 |        41 |
| Effects JS              |      3,225 |      3,227 |     3,584 |       357 |
| Music JS                |      1,720 |      1,779 |     2,048 |       269 |
| Music files             |  6,738,605 |  6,738,605 | 6,815,744 |    77,139 |

| Largest localized cold visit | Total base → E8-B |  JS base → E8-B | Remaining JS | Remaining text | Remaining including binary |
| ---------------------------- | ----------------: | --------------: | -----------: | -------------: | -------------------------: |
| Train                        |   15,863 → 15,827 | 11,260 → 11,224 |           40 |            557 |                     66,093 |
| Visitor                      |   14,822 → 14,822 |   5,109 → 5,109 |           11 |          1,562 |                     67,098 |
| Wind                         | 268,211 → 268,343 |   4,932 → 4,977 |          143 |          7,437 |                     10,185 |
| Moonkeeper                   |   79,386 → 79,498 |   5,012 → 5,031 |           89 |          1,300 |                      2,422 |
| Nursery                      |   11,363 → 11,388 |   3,864 → 3,889 |        1,231 |          4,996 |                     70,532 |
| Atlas                        |   14,915 → 14,918 |   4,800 → 4,803 |          317 |          1,466 |                     67,002 |

Decoded Train JS fell from 26,540 to 26,338 of 26,624 bytes. The lower sky remains one 48,552-byte decoded module. The effects, Train and Wind recording inventories are unchanged at 136,364, 755,472 and 853,166 bytes respectively, with shared assets counted only once on disk. Across the site, gzip JS rose from 81,062 to 81,204 bytes and CSS from 33,523 to 33,733. Raw static files total 13,469,179 bytes against 13,467,583 previously, before deployment configuration. The unchanged delivery checker also enforces the per-file, per-locale and complete distribution limits. Entry JS, CSS and several deferred scripts remain close enough to their limits that changing just the generated filenames warrants checking the actual build.

## Parity, risk and stopping point

A separate fixed-readback Chrome probe seeded random draws and used reduced motion at both viewport sizes. It compared PNG hashes for cold and warm Train, Wind, Moonkeeper and Nursery canvases, all four Train stops and the five Wind buttons. All **34 pairs** matched in the final run. In an earlier run six desktop Train hashes differed. Readback showed 50–54 of 726,160 pixels differing by at most 5/255 per channel. The unchanged control also produced both initial hashes in separate runs. This evidence is limited to sampled stills. It cannot establish perceived motion or listening quality.

The [activation tests](../../tests/e2e/sky/village/activation.spec.ts) now check single initial painting and subsequent resize at two widths. The [music tests](../../tests/e2e/sky/audio/music.spec.ts) include unsupported playback and failed overlap recovery. Existing coverage exercises late decodes, interrupted drawing, loading failure and retry, cached image fallback, crossfades, visibility, language changes, gestures, focus and accessible dialog behavior. The implementation adds no endpoint, storage key, dependency, credential, cross-origin request or unverified markup. It keeps the original integrity checks and abort signals. No reference images, evidence locks, thresholds, audio, editorial content or CI settings changed.

Local verification covered the release build, asset and link checks, strict TypeScript, import and style checks, changed-file linting, 27 unit tests and 52 Chromium integration tests. The draft's hosted checks own the full browser matrix, pinned visual comparisons, source and release gates and Lighthouse audits. Review their results on the PR for the exact revision. The local traces and one-off probes stay outside the distribution.

Further preloading would violate deferred ownership. More cached pixels would increase memory pressure. Remaining first-use work is concentrated in graphics, text layout and verified media transfer. The tested alternatives either moved work into the flight, increased CPU costs or provided no consistent gain. Further scheduling changes, artwork changes or an off-thread renderer would need stronger evidence of visitor benefit. Inspect the original golden arc, first Train and Visitor reveals, Wind bell responses and soundtrack transitions manually before accepting the change. Physical-device responsiveness, battery and thermal verification remain with E9.
