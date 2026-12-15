// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Generate the fine detail once for the integrity-checked scene fragment.
// Shore and stars use the landscape's 1536 × 900 coordinates. Rays use solar radii of 100.
const { sin, cos, round, PI } = Math;
function scatter(
  count: number,
  seed: number,
  path: (random: () => number, i: number) => string,
) {
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  return Array.from({ length: count }, (_, i) => path(random, i)).join('');
}

export const starlight = scatter(165, 124321, (random) => {
  const x = round(random() * 1536 - 768),
    y = round(random() * 400);
  const s = random() ** 9 * 4 + 1;
  return `M${x} ${y}l1 -1 0 -${round(s)} 1 ${round(s)} 1 1 -1 1 -1 ${round(s)}v-${round(s)}Z`;
});

export const streamers = scatter(126, 700, (random, i) => {
  const angle = (2 * PI * i) / 126;
  const crown = (0.5 + 0.5 * sin(angle * 7 + cos(angle * 4))) ** 2;
  const length = 127 + random() * (63 + 105 * crown + 74 * cos(angle + 0.3) ** 4);
  const bend = 0.22 * sin(4 * angle + 0.9) - 0.18 * sin(2 * angle + 0.3);
  function point(r: number, shift = 0) {
    return `${round(r * cos(angle + shift))} ${round(r * sin(angle + shift))}`;
  }
  return `M${point(98)}Q${point(length * 0.76, bend * 0.45)} ${point(length, bend)}`;
});

export const filaments = scatter(26, 713, (random, i) => {
  const angle = 2 * PI * random();
  const h = i % 5 ? 93 + 13 * random() : 108 + 11 * random();
  const w = 3 + 7 * random();
  const point = (x: number, y: number) =>
    `${round(x * cos(angle) - y * sin(angle))} ${round(x * sin(angle) + y * cos(angle))}`;
  return [0, 1, 2]
    .map(
      (k) =>
        `M${point(96, -w)}C${point(h - 4, -w + k)} ${point(h + 9 + k, -2 * k)} ${point(h, 0.5 * w + k)}Q${point(h - 6, w + k)} ${point(97, w)}`,
    )
    .join('');
});

// Fine breaks in the water remain sharp above the moving reflection.
export const wavelets = scatter(136, 827, (random) => {
  const u = random();
  return `M${round(1450 * random() - 725)} ${round(642 + 246 * u)}h${round(2 + random() * (10 + 16 * u))}`;
});

function bank(side: number) {
  const coast = `M${side * 178} 901V902H${side * 770}V784L${side * 555} 864Q${side * 338} 878 ${side * 178} 901Z`;
  return (
    coast +
    scatter(32, 5433 + side, (random) => {
      const u = 0.47 + random() * 0.55;
      const height = round(8 + u ** 5 * (40 + random() * 167));
      const y = 908 - Math.max(0, u - 0.69) * 237;
      const x = side * round(768 * u);
      const left: string[] = [],
        right: string[] = [];
      for (let i = 1; i <= 7; i++) {
        // Mirror the winding with the bank so overlapping trees fill the shore.
        const w = -side * round(height * (0.027 + 0.014 * i) * (0.7 + 0.6 * random()));
        const tip = round(y - height + (i * height) / 7);
        const branch = (direction: number) => `${x + direction * w} ${tip}`;
        left.push(branch(-1), `${x - round(0.38 * w)} ${tip - 1}`);
        right.push(branch(1), `${x + round(0.38 * w)} ${tip - 1}`);
      }
      return `M${x} ${round(y - height)}L${right.join(' ')} ${left.reverse().join(' ')}Z`;
    })
  );
}
export const shoreline = bank(-1) + bank(1);
