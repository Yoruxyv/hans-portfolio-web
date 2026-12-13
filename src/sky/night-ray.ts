import { mix, at } from './night-field';
import type { Brush } from './night-brush';
const { sin } = Math;
export function makeRay(brush: Brush) {
  const { layerAt, dot, stroke, slash, glow, ribbon, shape, ramp, diamond, halo } =
    brush;
  function ray(t: number, z: number, hover: boolean) {
    const beat = t * 1.84;

    const drifting = sin(t * 0.97);
    const spots: [number, number][] = [];
    layerAt(
      2 + 12 * z,
      11 * z,
      -0.17 + 0.05 * drifting + z * 0.29,
      1 - z * 0.19,
      1,
      () => {
        halo(51, hover ? '#37c5d4' : '#448edd');
        const tail = (u: number) =>
          at(-16 - u * 102, u * (14 * sin(beat - u * 4) - 10) - 10 * u * u);
        ribbon(tail, 0, 1, 0.74, 2.1, false);
        const end = tail(1);
        glow(end.x, end.y, 10, true, 0.85);
        diamond(end.x, end.y, 3.5, '#ffe6ad');
        for (const side of [-1, 1]) {
          const flex = 0.85 + 0.14 * sin(beat + side * 0.37);
          const tip = 51 * flex;
          const a = -27 + 8 * sin(beat - 0.56);
          brush.ink.save();
          brush.ink.scale(1, side);
          brush.ink.beginPath();
          brush.ink.moveTo(32, 5);
          brush.ink.bezierCurveTo(15, 22, -5, 17 + tip * 0.56, a, tip);
          brush.ink.bezierCurveTo(a + 10, tip - 16, -8, 19, -28, 5);
          brush.ink.lineTo(-20, -2);
          brush.ink.lineTo(24, -3);
          brush.ink.closePath();
          brush.ink.fillStyle = ramp(
            -9,
            0,
            9,
            tip,
            '#243974',
            '#336baa',
            '#36a7c4',
            '#88e4de',
            '#eaf8cf',
          );
          brush.ink.fill();
          brush.ink.save();
          brush.ink.clip();
          for (let k = 0; k < 17; k++) {
            const x = -22 + k * 3.4;
            slash(
              x,
              1,
              x + 13,
              tip * 0.59 - k * 0.5,
              a + k * 0.94,
              tip - k * 0.45,
              ['#143e79aa', '#c1f6e576', '#137faecc', '#8bcfe6b8'][k % 4] ?? '#8bcfe6',
              1.3 + sin(k) * 0.71,
            );
          }
          brush.ink.restore();
          slash(-27, 5, -10, 16, a, tip, '#519ece', 1.2);
          brush.ink.beginPath();
          brush.ink.moveTo(32, 5);
          brush.ink.bezierCurveTo(15, 22, -5, 17 + tip * 0.56, a, tip);
          stroke('#c6ffed', 1.7);
          slash(27, 7, 4, 18, a + 1, tip - 1, '#86dfec', 1.41);
          for (let i = 0; i < 12; i++) {
            const q = i / 12;
            dot(
              18 - 35 * q + 4 * sin(i * 6),
              9 + q * (tip - 18) + 2.4 * sin(i * 5),
              0.41 + (i % 3) * 0.37,
              '#acece9',
            );
          }
          for (const [x, y] of [
            [-18, 39],
            [-4, 26],
            [12, 14],
          ] as const) {
            dot(x, y * flex, 1.65, '#ffedbb');
            spots.push([x, y * flex * side]);
          }
          brush.ink.restore();
        }
        shape(
          'M-36 1Q-21 -3 -12 -8C3 -18 21 -13 30 -10Q43 -10 39 -18Q48 -10 33 -4L33 4Q48 11 39 18Q43 10 30 10C19 10 3 18 -12 8Q-21 3 -36 1',
          ramp(2, -13, 0, 13, '#63dbd6', '#1c4a86', '#123564', '#267ba8', '#6dded8'),
        );
        shape('M-31 0L-3 -4L13 -2Q-1 4 -31 0', '#4385ae');
        shape('M-28 0Q-7 -3 7 -1M12 -1L21 -1', '#a5dbd4', 1.14);
        for (const d of [-1, 1]) {
          brush.ink.save();
          brush.ink.scale(1, d);
          shape('M16 11Q24 8 32 10Q44 12 39 17M32 4Q43 9 42 14', '#deffe7', 1.51);
          dot(27, 8, 2.21, '#0d3765');
          dot(28, 7.6, 1.35, '#ffe99c');
          for (let j = 0; j < 7; j++)
            dot(j * 4 - 11, 6 + sin(j * 4) * 1.63, j % 2 ? 0.7 : 1.25, '#6ec8de');
          brush.ink.restore();
        }
      },
    );
    if (z > 0) {
      layerAt(-14 * z, -18 * z, 0, 1, z, () => {
        const constellation: [number, number][] = [
          [-59, 7],
          [-35, -13],
          [-16, -5],
          [2, -17],
          [20, -10],
          [39, 8],
          [10, 1],
          [-11, 13],
          [-32, 4],
          [-59, 7],
        ];
        const p = constellation.map(([x, y], i) => {
          const [u, v] = spots[i % spots.length] ?? [0, 0];
          return at(mix(u, x, z), mix(v, y, z));
        });
        brush.ink.beginPath();
        p.forEach((a) => {
          brush.ink.lineTo(a.x, a.y);
        });
        stroke('#ffdb7ec4', 1.15);
        for (let i = 0; i < p.length - 1; i++) {
          const a = p[i];
          if (!a) continue;
          glow(a.x, a.y, 15, true, 0.91);
          dot(a.x, a.y, 1.96, '#ffefaf');
          if (i % 2 === 1) diamond(a.x, a.y, 5.2, '#fff9d5');
        }
      });
    }
  }

  return ray;
}
