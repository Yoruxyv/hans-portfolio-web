# The painting, village and night sky

## Rendering surfaces

```mermaid
flowchart LR
  P[Responsive poster] --> B[Deferred renderer startup]
  B --> G[WebGL program and textures]
  B -->|No usable WebGL| C[Canvas patches]
  G -->|Setup failure or context loss| C
  C -->|Unavailable| P
  G --> F[Presented frame]
  C --> F
  F -->|Pause or hide| S[Stop frame work]
  S -->|Eligible again| F
```

[Painting](../../src/sky/painting/painting.ts) keeps the poster underneath startup. Follow `afterPosterPaint`, `boot` and `present` for the handoff. The [shader](../../public/media/painting-shader.glsl) samples painting and depth in one pass. Normalized input follows the displayed surface even when the drawing buffer shrinks. Check current image selection, depth decode and context loss before debugging a static poster. [Renderer policy](overview.md#runtime-and-artwork) explains software GPUs. [Painting and lifecycle specs](../../tests/e2e/sky/rendering) cover fallback and motion changes.

[Artwork coordinates](../../src/sky/build/artwork.ts) locate real buttons over painted panes. [Discovery](../../src/sky/village/discovery.ts) binds the moon and the [personal desk note](../../src/sky/village/Desk.astro) directly. The note uses localized profile copy. A section link closes the desk and queues its own jump after the page unlocks scrolling. A new modal or page teardown cancels the jump. [Village windows](../../src/sky/village/village.ts) record the button center for the golden fairy flight. Pointer clicks set `data-window-flight`. Keyboard users reach the same dialog without that departure. Keep the base animation in [village.css](../../src/sky/village/village.css) and the adaptive continuation for Wind and Moonkeeper in [flight.css](../../src/sky/village/flight.css). Sound follows actual animation events. Check [activation, focus and discovery](../../tests/e2e/sky/village) under delayed delivery.

## One dialog, many visits

```mermaid
flowchart TD
  O[Open or retry] --> L[New visit signal and eight second timer]
  L --> M[Runtime and selected module]
  L --> R[Cached package or verified fragment and optional texture]
  L --> C[Stylesheet and optional sound controls]
  M --> P[Present while active]
  R --> P
  C --> P
  P --> A[Clone, mount, resize and sync]
  A --> K[Cache successful package]
  L -->|Timeout or failure| X[Abort and offer retry]
  X --> O
  K -->|Close| D[Abort visit and retire clone]
  D --> O
```

[VillageScenes](../../src/sky/village/VillageScenes.astro) supplies URLs and digests from the [build registry](../../src/sky/build/scene-content.ts) and texture metadata. The [loader](../../src/sky/experience/experience-loader.ts) starts independent work together. [Verified fetch](../../src/sky/core/verified.ts) requires same origin, rejects redirects and passes integrity to Fetch. [Presentation](../../src/sky/experience/experience.ts) requires plain text before parsing the trusted fragment. Stylesheet links and dynamic imports use separate browser loading paths.

A queued import can outlive close. The eight-second timer covers mounting as well as resource loading. Check both signal and open state before publishing. A pending stylesheet is removed on abort. A successful link, clean template and compressed texture can survive reopen. Each visit gets a clone and optional fresh bitmap. Register partial cleanup before asynchronous work. Abort closes a late bitmap and removes a pending clone immediately. A completed clone can fade for 160 ms unless a reopen clears it first. Hidden or suspended visits cancel active work and synchronize paused state. A motion preference change also calls `sync`. Read `still()` for that preference separately from the paused flag. A pending load stopped on pagehide can restart on pageshow. Test timeout, failed setup and stale responses with [Nursery loading](../../tests/e2e/sky/experiences/nursery-loading.spec.ts).

## Scene reference

Each linked entry exports `mount`. Its sibling scene template and deferred CSS own markup and styling. The visit supplies resize observation, a motion query and cancellation. Use [art direction](../provenance/village-after-dark-art.md) when checking a change.

| Experience                                            | State and resources                                                                                                                                                                                                                                                      | Browser check                                                                            |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| [Star Nursery](../../src/sky/nursery/nursery.ts)      | `nursery-formation.ts` classifies aspect-corrected traces. Light and SVG shapes form a creation. A completed release records a star and a spiral can also record the nebula. See [flight ownership and fallback](overview.md#runtime-and-artwork).                       | [Early release and teardown](../../tests/e2e/sky/experiences/nursery-loading.spec.ts)    |
| [Midnight Visitor](../../src/sky/visitor/visitor.ts)  | `visitor-motion.ts` models the kitten and `visitor-art.ts` updates SVG parts. Accepted pets accumulate across visits. The third-stroke sound counts within a visit.                                                                                                      | [Visitor](../../tests/e2e/sky/experiences/visitor.spec.ts)                               |
| [Moonkeeper](../../src/sky/moonkeeper/moonkeeper.ts)  | Build-only paths, `moonkeeper.webp` and the canvas painter support reflection alignment. The motion model reports the koi encounter. Cancel captured drags on suspension and keep hit testing aligned when slow frames shrink the buffer.                                | [Integrity, resize and cancellation](../../tests/e2e/sky/experiences/moonkeeper.spec.ts) |
| [What the Wind Kept](../../src/sky/wind/wind.ts)      | `wind-art.ts` draws from one verified `wind.webp`. A sweep can strike the bells together. Keep the six invitations separate from the five voices. Release stage and seal buffers on dismissal.                                                                           | [Sweep and weather](../../tests/e2e/sky/experiences/wind.spec.ts)                        |
| [The Sea Between Stops](../../src/sky/train/train.ts) | `train-art.ts` schedules carriage and coast drawing. `train-stroke.ts` distinguishes marks and loops. See [artwork reuse](#train-artwork-across-visits) for the two cache lifetimes. Four distinct reveals set the journey mask, so repeating one stop cannot finish it. | [Train](../../tests/e2e/sky/experiences/train.spec.ts)                                   |
| [Celestial Atlas](../../src/sky/atlas/atlas.ts)       | `folio.svg` and `binding.ts` supply the book artwork. A narrow layout uses one leaf. Keep the nebula entry hidden until the star is earned. Mark an unread page read on visible render with the index closed.                                                            | [Turns, blocked storage and reset](../../tests/e2e/sky/experiences/atlas.spec.ts)        |

[Lower sky](../../src/sky/night/night.ts) owns a separate canvas and clock. A nonzero scroll offset and more than 12 CSS pixels of viewport below the hero trigger the [encounter layer](../../src/sky/night/encounters.ts). The import is attempted once per engine. Failure leaves the starfield running. Routes, brush, links and accessible controls share that host. The [brush](../../src/sky/night/night-brush.ts) caches painted stamps by name until abort. The [mobile planet](../../src/sky/night/visitors/night-planet.ts) can use a scrolling canvas between frames and falls back to the fixed sky if its context is unavailable. The swallow and answering star join six travellers including the planet, letter, comet, ray, kite and jelly. Check [encounter tests](../../tests/e2e/sky/rendering/encounters.spec.ts) for scrolling and input and [unit cases](../../tests/unit/sky) for portable motion and persistence rules.

[Memories](../../src/sky/core/memories.ts) validates fourteen absent, unread or read slots plus the pet count and hexadecimal train mask. Preserve slot order across languages. Blocked storage falls back to document state. Storage and pageshow refresh the belfry. The [book controller](../../src/sky/atlas/atlas.ts) keeps the last page index in module memory for this document. Reopening starts at the cover and uses the bookmark when opening the book. A new document loses that position even when the saved memories remain. Confirmed reset clears both. The desk note is independent of progress.

## Train artwork across visits

[The carriage renderer](../../src/sky/train/train-art.ts) draws the coast procedurally. Two kinds of reuse keep that work off the input path.

- **During a visit**, up to three coast canvases serve the current stop, departing stop and preview. A new preview can repaint a spare canvas without disturbing the transition. Gesture feedback and resize finish synchronously.
- **Between visits**, the loaded module keeps one set of lossless PNG blobs in the current document. On teardown, [Train](../../src/sky/train/train.ts) asks a completed carriage to snapshot the stop-zero coast, foreground strip and droplets before shrinking its canvases. The cache holds no live canvases or animation state. Reloading or navigating to a new document starts cold. The Atlas journey mask persists separately.

The key is the glass width and height in CSS pixels plus the effective backing scale. That scale depends on device density and the remaining canvas pixel budget. A mismatch bypasses the saved set. The next snapshot replaces it. Resizing during a visit rebuilds synchronously, without awaiting cached images.

A matching opening copies the available slots. It draws each decoded bitmap into a new visit-owned canvas and closes the bitmap even on cancellation. A pending or failed encode, an evicted initial coast or a decode failure leaves that layer to the original drawing routine. Late encoders write only to their own array. Dismissal during setup releases partial surfaces without publishing an incomplete carriage.

This trades some first-dismissal encoding work for less procedural painting on reopen. To measure it, separate cold open, first close and same-size reopen, then vary the glass dimensions. Compare the [recorded trade-offs](../engineering/experience-activation.md#train-artwork-reuse) and [activation tests](../../tests/e2e/sky/village/activation.spec.ts) for interrupted painting, size changes and late decode cleanup.

## Listening

```mermaid
flowchart LR
  Saved[Saved on] --> Standby[Wait for trusted interaction]
  Standby --> Device[Resume Web Audio]
  Press[Enable waveform] --> Device
  Device --> FX[Foreground cues]
  Device --> Music[Deferred music module]
  Music -->|Opus supported| Play[Verified current track]
  Play --> Next[Prepare next track]
  Next -->|Ready| Fade[Equal power overlap]
  Fade --> Play
  Next -->|Late| Play
  Scene[Wind or Train gesture] --> Mix[Scene device and recordings]
```

[Startup](../../src/browser/start.ts) imports [soundscape](../../src/sky/audio/soundscape.ts) on demand or to restore standby. A saved switch allows mute before a device opens. A trusted click away from the switch, Enter or Space resumes standby. A second press can cancel pending startup. Resume has a three-second guard. Missing Web Audio leaves the visual experience usable. [Cues](../../src/sky/audio/cues.ts) keeps a replaceable player so silent scenes need no synthesizer. A new effect fades the previous output including its reflection. The first kitten playback has an 850 ms fetch and decode window. A successful decode stays available for this document. The stroke counter belongs to the sound session and is keyed by the visit signal, independently of saved pet progress.

[Music](../../src/sky/audio/music.ts) checks Opus support independently. Follow the score order, ducking levels, six-second transition and two-playhead recovery in [Sound of the Night](../provenance/sound-of-the-night.md#continuous-music). Opening a desk or experience dialog changes music gain. A cue does not seek the track. Blur silences effects. Hidden playback saves position and releases players and object URLs. Page exit closes the device. Check [music and soundscape tests](../../tests/e2e/sky/audio) separately when effects work but tracks are silent.

[Scene controls](../../src/sky/audio/sound.ts) share mute preference but own a separate context and stop on blur or visit abort. [Environment](../../src/sky/audio/environment.ts) combines shared bird and insect recordings with each scene's recording table.

The scene device has a five-second startup guard. Weather changes cancel pending work and wait 125 ms before arranging new layers. Each uncached decode shares a 6.5-second deadline with its transfer. The mix keeps encoded bytes and up to three decoded recordings across weather changes. Stopping the mix clears both caches. Verify a failed layer and a weather change while loading. Preserve [Wind](../provenance/wind-recordings.md), [Train](../provenance/train-recordings.md) and [sample credits](../../THIRD_PARTY_NOTICES.md). The software header does not license recordings or linked songs.
