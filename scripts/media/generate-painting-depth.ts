// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { depthMask } from '@/shared/painting-depth';

const depthWidth = 384;
const depthHeight = 307;

// Traced on the canonical 1879 × 1500 reproduction. These paths contain depth only.
const contours = [
  {
    value: 83,
    feather: 5,
    path: `M 36 1061 Q 106 1069 162 1084 Q 225 1096 272 1073
      L 668 1090 Q 734 1066 799 1022 Q 832 1003 872 1023
      Q 906 1070 965 1044 Q 1068 990 1152 956 Q 1206 925 1252 927
      Q 1310 927 1358 947 Q 1402 918 1470 922 Q 1533 897 1602 874
      Q 1622 830 1674 830 Q 1710 815 1690 788 Q 1729 759 1798 748
      L 1845 759 L 1879 1500 H 0 Z`,
  },
  {
    value: 143,
    feather: 6,
    path: `M 40 1264 Q 150 1279 220 1257 L 717 1212 Q 795 1148 881 1146
      Q 1011 1173 1124 1131 Q 1205 1106 1311 1122 Q 1378 1072 1450 1060
      Q 1492 1074 1538 1054 Q 1599 1048 1668 1064 Q 1763 1054 1850 1040
      L 1879 1500 H 0 Z`,
  },
  {
    value: 138,
    feather: 3,
    path: `M 1038 1171 Q 1055 1121 1056 1072 L 1055 957 L 1065 935
      L 1074 1064 Q 1073 1133 1091 1165 L 1108 1220 L 1016 1220 Z`,
  },
  {
    value: 248,
    feather: 4,
    path: `M 368 1468 Q 362 1434 355 1411 Q 279 1364 268 1288
      Q 258 1200 302 1127 Q 326 1084 321 1027 Q 279 958 297 862
      Q 299 798 319 733 L 303 548 Q 300 511 309 481
      Q 311 546 326 568 L 344 625 Q 357 603 351 556 Q 351 510 361 486
      Q 375 481 369 550 Q 379 489 370 423 Q 358 370 359 326
      Q 362 245 365 189 Q 365 163 389 112 Q 412 145 407 185
      Q 406 238 391 296 Q 387 362 405 409 Q 434 454 439 505
      L 443 674 Q 454 660 462 625 Q 473 666 474 746 Q 490 795 494 882
      L 503 985 Q 515 952 513 910 Q 511 888 524 871 L 531 982
      Q 542 952 549 913 L 565 858 Q 565 901 587 937 Q 612 992 653 1037
      Q 709 1089 729 1165 Q 737 1196 733 1240 Q 759 1189 799 1185
      Q 752 1221 761 1267 Q 767 1300 823 1326 Q 885 1368 883 1427
      Q 879 1452 874 1474 L 366 1482 Z`,
  },
];

const pixels = Buffer.alloc(depthWidth * depthHeight, 20);
for (const { value, feather, path } of contours) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${depthWidth}" height="${depthHeight}" viewBox="0 0 1879 1500" preserveAspectRatio="none"><path fill="#fff" d="${path}"/></svg>`;
  const alpha = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .blur(feather)
    .extractChannel('alpha')
    .raw()
    .toBuffer();
  for (const [index, initial] of pixels.entries()) {
    pixels[index] = Math.round(
      initial + ((value - initial) * (alpha[index] ?? 0)) / 255,
    );
  }
}
const target = fileURLToPath(
  new URL(`../../public/media/${depthMask.file}`, import.meta.url),
);
await sharp(pixels, { raw: { width: depthWidth, height: depthHeight, channels: 1 } })
  .toColourspace('b-w')
  .png()
  .toFile(target);
