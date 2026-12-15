// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import provenance from '@/content/provenance.json';
import { media } from '@/shared/media';

// Painted window centres in the original 1879 × 1500 image. On narrow
// screens the last lit house gives the desk its own space beside the Visitor.
export const deskWindow = { x: 1278, y: 1260, compact: { x: 1647, y: 1343 } };
export const nurseryWindow = { x: 917, y: 1262 };
export const visitorWindow = {
  x: 1369,
  y: 1212,
  pane: { '--pane-width': '1.25cqw', '--pane-height': '.78cqw', '--lean': '8deg' },
};
export const moonkeeperWindow = {
  x: 1137,
  y: 1360,
  pane: { '--pane-height': '1.65cqw', '--lean': '3deg' },
};
// A single ochre pane below the long blue roof and the lancet under the spire.
export const windWindow = {
  x: 1427,
  y: 1283,
  pane: { '--pane-width': '.72cqw', '--pane-height': '1.08cqw' },
};
export const trainWindow = {
  x: 1083,
  y: 1251,
  pane: {
    '--arch': '50% 50% 8% 12% / 40% 47% 6% 9%',
    '--pane-width': '.88cqw',
    '--pane-height': '2cqw',
  },
};
// Register the pinprick and both soft rays on the right edge of the opening.
const glintCentre = 'at 62% 59%';
export const atlasWindow = {
  x: 1069,
  y: 1175,
  pane: {
    '--pane-width': 'clamp(26px, 2.8cqw, 46px)',
    '--pane-height': 'var(--pane-width)',
    '--lean': '-12deg',
    '--arch': '0',
    '--ambient': 'belfry-catch 6s 3s infinite',
    '--found': 'belfry-rest 18s 3s infinite',
    '--unread': 'belfry-glint 5s 3s infinite',
    '--reflection': [
      `radial-gradient(circle 2px ${glintCentre}, #fffdea 28%, #ffe9ad 52%, transparent)`,
      `radial-gradient(31% 3% ${glintCentre}, #fff4ca, #ffe4a585 43%, transparent)`,
      `radial-gradient(3% 38% ${glintCentre}, #fff4ca, #ffe4a585 43%, transparent)`,
      `radial-gradient(circle 6px ${glintCentre}, #ffd27b66, transparent)`,
    ].join(','),
  },
};
export const painting = provenance.artwork;
export const paintingSrcset = painting.delivery.renditions
  .map((asset) => `${media(asset.file)} ${asset.width}w`)
  .join(', ');

type Vertex = [x: number, y: number];
type Segment = [Vertex, Vertex] | [Vertex, Vertex, Vertex];

// Sample one contour for both the visible stroke and its moving motes. Doing
// this at build time keeps curve flattening off the pointer-up critical path.
/**
 * Flatten joined curves starting at the supplied vertex. Each segment gives
 * one or two control points followed by its endpoint in artwork coordinates.
 * @returns Space-separated coordinates for 48 samples plus the final endpoint.
 * @throws If the segment count is zero or does not divide 48 evenly.
 */
export function filament(start: Vertex, ...segments: Segment[]) {
  const samples: number[] = [];
  const steps = 48 / segments.length;
  if (!Number.isInteger(steps))
    throw new Error('Each arc needs a whole number of samples');
  for (const segment of segments) {
    const [control, second, third] = segment;
    const end = third ?? second;
    for (let step = 0; step < steps; step++) {
      const t = step / steps,
        u = 1 - t;
      for (const axis of [0, 1] as const) {
        const value = third
          ? u ** 3 * start[axis] +
            3 * u * u * t * control[axis] +
            3 * u * t * t * second[axis] +
            t ** 3 * end[axis]
          : u * u * start[axis] + 2 * u * t * control[axis] + t * t * end[axis];
        samples.push(Math.round(value * 10) / 10);
      }
    }
    start = end;
  }
  return samples.concat(start).join(' ');
}
