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

[Artwork coordinates](../../src/sky/build/artwork.ts) locate real buttons over painted panes. [Discovery](../../src/sky/village/discovery.ts) binds the moon and the [personal desk note](../../src/sky/village/Desk.astro) directly. The note uses localized profile copy. Its section jumps wait for close before focusing the destination heading. [Village windows](../../src/sky/village/village.ts) record the button center for the golden fairy flight. Pointer clicks set `data-window-flight`. Keyboard users reach the same dialog without that departure. Keep the base animation in [village.css](../../src/sky/village/village.css) and the adaptive continuation for Wind and Moonkeeper in [flight.css](../../src/sky/village/flight.css). Sound follows actual animation events. Check [activation, focus and discovery](../../tests/e2e/sky/village) under delayed delivery.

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

A queued import can outlive close. Check both signal and open state before publishing. A pending stylesheet is removed on abort. A successful link, clean template and compressed texture can survive reopen. Each visit gets a clone and optional fresh bitmap. Register partial cleanup before asynchronous work. Abort closes a late bitmap and removes a pending clone immediately. A completed clone can fade for 160 ms unless a reopen clears it first. Hidden or suspended visits cancel active work and synchronize paused state. A pending load stopped on pagehide can restart on pageshow. Test timeout, failed setup and stale responses with [Nursery loading](../../tests/e2e/sky/experiences/nursery-loading.spec.ts).

## Scene reference

Each linked entry exports `mount`. Its sibling scene template and deferred CSS own markup and styling. The visit supplies resize observation, a motion query and cancellation. Use [art direction](../provenance/village-after-dark-art.md) when checking a change.

| Experience                                            | State and resources                                                                                                                                                                                                                                | Browser check                                                                            |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [Star Nursery](../../src/sky/nursery/nursery.ts)      | `nursery-formation.ts` classifies aspect-corrected traces. Light and SVG shapes form a creation. Release records a star and a spiral can also record the nebula. The hero can own a departing flight beyond close and must retire its definitions. | [Early release and teardown](../../tests/e2e/sky/experiences/nursery-loading.spec.ts)    |
| [Midnight Visitor](../../src/sky/visitor/visitor.ts)  | `visitor-motion.ts` models the kitten and `visitor-art.ts` updates SVG parts. Accepted pets accumulate across visits. The third-stroke sound counts within a visit.                                                                                | [Visitor](../../tests/e2e/sky/experiences/visitor.spec.ts)                               |
| [Moonkeeper](../../src/sky/moonkeeper/moonkeeper.ts)  | Build-only paths, `moonkeeper.webp` and the canvas painter support reflection alignment. The motion model reports the koi encounter. Cancel captured drags on suspension and keep hit testing aligned when slow frames shrink the buffer.          | [Integrity, resize and cancellation](../../tests/e2e/sky/experiences/moonkeeper.spec.ts) |
| [What the Wind Kept](../../src/sky/wind/wind.ts)      | `wind-art.ts` draws from one verified `wind.webp`. A sweep can strike the bells together. Keep the six invitations separate from the five voices. Release stage and seal buffers on dismissal.                                                     | [Sweep and weather](../../tests/e2e/sky/experiences/wind.spec.ts)                        |
| [The Sea Between Stops](../../src/sky/train/train.ts) | `train-art.ts` schedules carriage and coast drawing. `train-stroke.ts` distinguishes marks and loops. Reuse painted layers within the visit. Four distinct reveals set the journey mask, so repeating one stop cannot finish it.                   | [Train](../../tests/e2e/sky/experiences/train.spec.ts)                                   |
| [Celestial Atlas](../../src/sky/atlas/atlas.ts)       | `folio.svg` and `binding.ts` supply the book artwork. A narrow layout uses one leaf. Keep the nebula entry hidden until the star is earned. Mark an unread page read on visible render with the index closed.                                      | [Turns, blocked storage and reset](../../tests/e2e/sky/experiences/atlas.spec.ts)        |

[Lower sky](../../src/sky/night/night.ts) owns a separate canvas and clock. Scroll and hero position gate the [encounter layer](../../src/sky/night/encounters.ts). Routes, brush, links and accessible controls share that host. The swallow and answering star join six travellers including the planet, letter, comet, ray, kite and jelly. Check [encounter tests](../../tests/e2e/sky/rendering/encounters.spec.ts) for scrolling and input and [unit cases](../../tests/unit/sky) for portable motion and persistence rules.

[Memories](../../src/sky/core/memories.ts) validates fourteen absent, unread or read slots plus the pet count and hexadecimal train mask. Preserve slot order across languages. Blocked storage falls back to document state. Storage and pageshow refresh the belfry. Confirm reset through the book. The desk note is independent of progress.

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

[Startup](../../src/browser/start.ts) imports [soundscape](../../src/sky/audio/soundscape.ts) on demand or to restore standby. A saved switch allows mute before a device opens. A trusted click away from the switch, Enter or Space resumes standby. A second press can cancel pending startup. Resume has a three-second guard. Missing Web Audio leaves the visual experience usable. [Cues](../../src/sky/audio/cues.ts) keeps a replaceable player so silent scenes need no synthesizer. A new effect fades the previous output including its reflection. The kitten sample has an 850 ms fetch and decode window.

[Music](../../src/sky/audio/music.ts) checks Opus support independently. Follow the score order, ducking levels, six-second transition and two-playhead recovery in [Sound of the Night](../provenance/sound-of-the-night.md#continuous-music). Opening a desk or experience dialog changes music gain. A cue does not seek the track. Blur silences effects. Hidden playback saves position and releases players and object URLs. Page exit closes the device. Check [music and soundscape tests](../../tests/e2e/sky/audio) separately when effects work but tracks are silent.

[Scene controls](../../src/sky/audio/sound.ts) share mute preference but own a separate context and stop on blur or visit abort. [Environment](../../src/sky/audio/environment.ts) combines shared bird and insect recordings with each scene's recording table. Verify a failed layer and a weather change while loading. Preserve [Wind](../provenance/wind-recordings.md), [Train](../provenance/train-recordings.md) and [sample credits](../../THIRD_PARTY_NOTICES.md). The software header does not license recordings or linked songs.
