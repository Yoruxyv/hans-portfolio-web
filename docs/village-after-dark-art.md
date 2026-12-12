# The Star Nursery prototype

The existing village window opens a pocket of drifting stardust. Press and guide the dust with a mouse or finger. Use the arrow keys to steer and Space or Enter to start and finish a gather. The first short gesture leaves a small cluster. Form a creation, release it into the portfolio painting, then reopen the window to gather again.

## Formation rules

Distances are measured against the field’s shorter side.

| Gesture                                                                                                                          | Creation      |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Gather twice within 27% of the shorter side in the warm left half                                                                | Golden star   |
| Gather twice within the same distance in the cool right half                                                                     | Blue star     |
| Sweep across 35% or more of the shorter side, with displacement at least 82% of the total path                                   | Comet         |
| Leave one cluster, then gather at least 27% of the shorter side away                                                             | Twin stars    |
| Trace a loop at least 45% of the shorter side long that returns within 12% of its starting point and turns at least 3.85 radians | Ringed star   |
| Draw a long open curl at least 55% of the shorter side long that turns at least 2.5 radians                                      | Spiral nebula |

Loops and sweeps have priority over open curls. All three take priority over pairing a gather with a prior cluster. A cancelled gesture preserves the existing cluster. Every outcome is available on every visit. The shape’s initial heading and a bounded value derived from the sampled positions and path length give reproducible differences in hue and size.

## Rendering and release

Canvas 2D draws 144 drifting motes in two loose banks. The renderer samples a gesture at intervals of at least 1.2% of the shorter side. It halves the sample count at 96, preserving the entry point of slow loops. The build samples each contour into a polyline. Its vertices double as destinations for the dust, so the browser never has to flatten a curve during a gesture.

The first second belongs to the gesture. Forty-eight lights leave sampled points on the stroke and drift toward an outline larger than the finished object. At 1.06 seconds the targets collapse inward. A faint silhouette contracts around the knot of light. At 1.78 seconds the targets spring outward again. The core brightens, overshoots and settles as the extra lights dissolve. At three seconds only the original dust remains. A weak alternating pull carries nearby motes toward and away from the creation.

| Creation | While observing                                               | In the painting                                                             |
| -------- | ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Gold     | A slow 36-second corona circles a breathing core.             | A broad rising hook opens into a corona.                                    |
| Blue     | The long rays and the cooler heart pulse at different rates.  | A steep S-curve ends in a widening crown of rays.                           |
| Comet    | The wake bends and shortens behind its leading light.         | The head turns toward the launch tangent and follows a quick rightward arc. |
| Twins    | Two lights turn around a shared center every 6.4 seconds.     | The pair keeps orbiting while their shared center traces a loop.            |
| Ring     | Dust and moons revolve in a tilted plane every eight seconds. | A bank to either side precedes an expanding belt of dust.                   |
| Nebula   | Inclined arms spiral around the core over 22 seconds.         | A long inward spiral leaves the arms hanging in the painted cloud.          |

The two animated parts share a local origin and start together. Release is available immediately. The painting takes the creation's current position, tint, heading and elapsed animation time. A negative delay advances both parts and any unfinished ignition to that instant. A creation gathers back to the lit window during the first 21% of its passage. At 25% it starts climbing. Each family follows its own curve for the next 49%. The core then draws inward as the light around it disperses. Flights take 4.4 to 6.8 seconds including the return to the window.

Each cubic path is defined once in the painting’s 1,879 × 1,500 coordinate system, relative to the village window. The CSS motion path and the two trailing strokes reference that geometry. Matching their progress keeps the thread attached to the creation as it rounds a bend. The view box maps the Nursery pose to the painting. A shorter climb on shallow screens leaves room for the header.

Only the end of the outer flight removes its SVG. Closing the page, opening a dialog, hiding the painting or disabling motion interrupts the whole flight. The manual meteor has its own template and trajectory. Both use the same two-flight limit.

The static sky and planets sit behind one transparent Canvas. Dust uses two cached light sprites. The simulation limits the distance advanced by a single frame during formation and limits settled dust updates to about 20 per second. The two SVG parts can keep moving between dust frames. Hiding the document pauses both. Closing the dialog cancels the animation frame, releases the backing store (at most 1,000 × 640 pixels) and restores focus to the window. Reduced motion uses the same gesture rules with a still preview and a still reward. The release budgets count all scripts and styles, and the page HTML includes the decorative shapes.

The new artwork and motion code were authored for the portfolio. The dust lanes, planets, contours and wakes are original procedural SVG and Canvas geometry. The existing painting and its credit are unchanged. The interaction references informed gradual accumulation, drawing that responds to the hand, outcomes caused by local rules, and exploratory motion. [Osmos](https://www.osmos-game.hemispheregames.com/) · [Silk](https://weavesilk.com/) · [Making Sandspiel](https://maxbittker.com/making-sandspiel/) · [flOw](https://thatgamecompany.com/flow/)

## Performance limits

The local release after review fixes measured 15,318 of 15,360 gzip bytes for JavaScript and 20,375 of 20,480 for CSS. That leaves 42 and 105 bytes respectively. Five Lighthouse runs per profile averaged 100 on desktop and 95 on mobile, exactly the mobile performance threshold. Lighthouse measurements describe the approved prototype before branch reconciliation. Hosted checks govern the submitted revision.

With Pixel 7 touch emulation and 4× CPU slowdown, each flight measured 16.7 ms between animation callbacks at the median and 33.4 ms at the 95th percentile. Each included one gap over 50 ms. Callback intervals do not measure actual frame presentation on physical devices. The next investigation should examine build costs and frame pacing separately. All existing budgets remain in force.

## Deferred discoveries

The Nursery stores no progress and shows no achievement notifications. A future phase covering all Easter eggs can consider a shared Celestial Atlas. Use stable experience and family IDs, localize names at display time, and record only a completed release or its equivalent still reward. Cancelled flights and ordinary meteors would earn nothing.

One option is a versioned localStorage flag per discovery, shared across the three language routes on the same origin. Treat invalid values as unknown and fall back to page memory if storage is unavailable. No account, backend or analytics are needed. An isolated bundle estimate added 126 compressed JavaScript bytes for storage and announcement logic alone, before visible feedback.
