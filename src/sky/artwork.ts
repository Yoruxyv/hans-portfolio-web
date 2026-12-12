import provenance from '@/content/provenance.json';
import { media } from '@/shared/media';

export const nurseryWindow = { x: 917, y: 1262 };
// The artwork credit crosses the upper panes on phones. Use the lit
// house in the foreground when the painting sits above the introduction.
export const visitorWindow = { x: 1369, y: 1212, compact: { x: 1137, y: 1360 } };
// The credit passes over the foreground pane at both extremes.
// Light the steeple on phones and use the rightmost row on wide screens.
export const moonkeeperWindow = {
  x: 1078,
  y: 1382,
  compact: { x: 1060, y: 935 },
  wide: { x: 1428, y: 1281 },
};
export const painting = provenance.artwork;
export const paintingSrcset = painting.delivery.renditions
  .map((asset) => `${media(asset.file)} ${asset.width}w`)
  .join(', ');

type Vertex = [x: number, y: number];
type Segment = [Vertex, Vertex] | [Vertex, Vertex, Vertex];

// Sample one contour for both the visible stroke and its moving motes. Doing
// this at build time keeps curve flattening off the pointer-up critical path.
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
