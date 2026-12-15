# Sound of the Night

Use the waveform at the lower right of the painting to enable music and effects. A diagonal slash indicates mute. The enabled waveform moves gently during the soundtrack and a little more during effects. Pausing motion or requesting reduced motion keeps it still. Sound starts off on a first visit. The page remembers the switch across reloads and language changes, then waits for a click, Enter or Space before opening the audio device. You can mute immediately without opening the device. Train and Wind keep their own listening gestures and mixes. Muting either scene also stops music and effects. Muting the waveform carries over to both scenes. These controls share `midnight-frequencies.environment.v1`, with a document fallback when storage is unavailable.

## Continuous music

The three original stereo Ogg Opus files are the approved listening-room exports. The score runs in this order and returns to the first track with the same six-second equal-power crossfade.

| Composition                   | Length | File in `src/sky/audio/music` |     Bytes | Integrated loudness |
| ----------------------------- | -----: | ----------------------------- | --------: | ------------------: |
| Where the River Keeps the Sky |   2:48 | river.ogg                     | 2,211,570 |          −20.5 LUFS |
| Two Windows Away              |   2:36 | windows.ogg                   | 2,135,213 |          −20.6 LUFS |
| The Far Side of Blue          |   3:04 | blue.ogg                      | 2,391,822 |          −20.6 LUFS |

These AI-assisted compositions were scored and synthesized for Hans Valerie’s portfolio in December 2026. Piano, strings, water, wind, rain and reverberation were synthesized offline. The listening reference supplied artistic direction only. No third-party recordings, sample packs or instrument libraries are included in the music. The recordings are portfolio assets under the [licensing scope](../licensing.md). No additional software dependency is required for playback.

The music uses a separate gain stage on the effects device. Normal gain is 0.36, about −29.4 LUFS for a single piece. Opening an experience gently lowers it to 0.18, about 6 dB below normal. Train and Wind use 0.14, about 8 dB below normal, to leave room for their environmental audio. Dismissing the experience restores the normal level. Individual effects keep their approved levels and do not change the soundtrack volume or playback position.

The music module loads after the device starts. Browsers reporting no Ogg Opus support skip the recording requests and keep the effects. Outside a saved crossfade, only the current file is fetched initially. At 22 seconds remaining, the next file can load with a 16-second deadline. Each transfer is same-origin, fingerprinted and SHA-256 verified before a browser media element decodes it. The previous player and object URL are released after the overlap. If the next recording is late or fails verification, the current track can loop. An unsuccessful transfer during crossfade restoration follows the same retry delay as a live transition.

Mute, page suspension and navigation save the track and playback time in this tab’s session storage under `midnight-frequencies.music.v1`. A crossfade also saves the incoming track’s position. The current document can reuse compressed audio in memory. Pending transfers are cancelled and players released. Returning to the visible page resumes enabled music.

After a refresh or a language change, the next interaction resumes enabled music from the saved position. If a crossfade was in progress, both recordings are needed to continue it. Muted music stays silent until enabled. If session storage is unavailable, position memory lasts only for the current document.

The music has its own deferred limits of 2 KiB Brotli JavaScript, 5 KiB decoded JavaScript, 2,350 KiB per track and 6,656 KiB of recordings in total. The existing page, activation and sound-effect budgets are unchanged.

## Listening guide

The 18 approved moments include intentional silence. The Sea Between Stops keeps its existing rail, window and coastal sounds. What the Wind Kept retains its five glass voices and environmental recordings.

| Moment                   | Treatment        | When to listen                                                                                                                                      |
| ------------------------ | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Golden starlight      | Gold leaf        | One departure on the real pointer flight. The air continues while pending and stops on arrival or cancellation. No extra strike or keyboard flight. |
| 2. Nursery dust          | Silence          | Repeated handfuls                                                                                                                                   |
| 3. Nursery star          | Afterglow        | One release, with no landing cue                                                                                                                    |
| 4. Nursery spiral        | Deep blue        | Galaxy formation                                                                                                                                    |
| 5. Midnight Visitor      | Chirrup and purr | Third accepted stroke in a visit. No counting sounds or moth cue.                                                                                   |
| 6. Moonkeeper alignment  | Silence          | Aligning the reflection                                                                                                                             |
| 7. Moonkeeper koi        | Ripple           | The requested koi brushes the water                                                                                                                 |
| 8. The Golden Feather    | Two wings        | The second swallow arrives                                                                                                                          |
| 9. The Answering Star    | Far light        | Gold returns along the thread                                                                                                                       |
| 10. The Wandering Planet | Silence          | Aligning the rings                                                                                                                                  |
| 11. Letter to the Stars  | Old crease       | Only the final fold                                                                                                                                 |
| 12. The Golden Comet     | Petals           | The sunflower opens                                                                                                                                 |
| 13. The Sky Ray          | Deep current     | The constellation lifts                                                                                                                             |
| 14. The Wind Kite        | Silence          | Wind owns the gusts                                                                                                                                 |
| 15. The Lantern Jelly    | Pearl            | The light appears inside the bell                                                                                                                   |
| 16. Atlas cover          | Cloth spine      | Once when opening                                                                                                                                   |
| 17. Atlas page           | Vellum           | Accepted turns only. The stereo sweep reverses on backward turns.                                                                                   |
| 18. Personal note        | Silence          | Reading                                                                                                                                             |

## Playback and sources

The effects module loads when you enable sound. Web Audio synthesizes the brush, paper and pitched layers with one two-second mono noise buffer per listening session. Output gain is 1.14, rounded from the audition level of 0.72 raised by 4 dB. A new foreground cue fades the prior one, including its reflection. The sky owns a released star after the Nursery closes. Scene-bound cues end with their visit. Losing visibility or focus silences effects and page exit closes the device.

The kitten is the only new sampled effect. Its first eligible stroke requests a fingerprinted, same-origin WAV with SHA-256 integrity verification. Fetch and decode have an 850 ms window. Late or cancelled results are discarded. The decoded buffer is reusable for this document. At 44.1 kHz the mono buffers occupy about 345 KiB for synthesis and 489 KiB for the kitten, excluding browser overhead.

Both excerpts are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Times refer to the linked high-quality previews.

| Recording                                                                          | Preview                                                             | Cut            | Filter band  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------- | ------------ |
| [Cat trilling by jsbarrett](https://freesound.org/people/jsbarrett/sounds/200336/) | [MP3](https://cdn.freesound.org/previews/200/200336_3159560-hq.mp3) | 9.780–10.310 s | 152–6,500 Hz |
| [Cat Purring by Worldsday](https://freesound.org/people/Worldsday/sounds/449926/)  | [MP3](https://cdn.freesound.org/previews/449/449926_1227830-hq.mp3) | 2.240–4.550 s  | 62–4,600 Hz  |

The cuts were mixed down to mono, filtered, levelled, faded and joined in order as 24 kHz, 16-bit PCM. The resulting `src/sky/audio/kitten.wav` is 136,364 bytes and lasts 2.84 seconds. Existing [Train](train-recordings.md) and [Wind](wind-recordings.md) recording credits still apply.
