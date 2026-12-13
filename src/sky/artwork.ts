import provenance from '@/content/provenance.json';
import { media } from '@/shared/media';

// Painted window centres in the original 1879 × 1500 image. On narrow
// screens the last lit house gives the desk its own space beside the Visitor.
export const deskWindow = { x: 1278, y: 1260, compact: { x: 1647, y: 1343 } };
export const nurseryWindow = { x: 917, y: 1262 };
export const visitorWindow = { x: 1369, y: 1212 };
export const moonkeeperWindow = { x: 1137, y: 1360 };
// Under the red roof, moving to the cypress edge on narrow screens.
// Leave the high pane by the steeple (1138, 1132) free for the next journey.
export const windWindow = { x: 790, y: 1256, compact: { x: 694, y: 1238 } };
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
