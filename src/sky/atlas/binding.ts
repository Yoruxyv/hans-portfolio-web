// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Static book geometry shared by all languages. No interpolated content.
export const binding = `<svg><defs>
<g id="fa-plate">
<use fill="url(#fa-headband)" stroke="#09101f" stroke-width="2" href="#fa-board"/>
<use fill="url(#fa-cloth)" href="#fa-board" opacity=".7"/>
<path fill="none" stroke="url(#fa-gilt)" stroke-width="1.5" d="M135 133q0-13 11-14l75-5m-86 17-4 639q0 16 20 14 266-20 540 5"/>
<path fill="none" stroke="#ddb880" stroke-width=".8" d="M155 781q-19-3-20-18m9 17-9-9"/>
<g transform="matrix(-1 0 0 1 1440 0)">
<use fill="url(#fa-headband)" stroke="#09101f" stroke-width="2" href="#fa-board"/>
<use fill="url(#fa-cloth)" href="#fa-board" opacity=".7"/>
<path fill="none" stroke="url(#fa-gilt)" stroke-width="1.5" d="M135 133q0-13 11-14l75-5m-86 17-4 639q0 16 20 14 266-20 540 5"/>
<path fill="none" stroke="#ddb880" stroke-width=".8" d="M155 781q-19-3-20-18m9 17-9-9"/>
</g>
<path fill="#dacca7" stroke="#c8ad85" stroke-width=".7" d="M720 136.6c-130-45.3-329-42.2-574-12.9l-4.7 654C351 752.2 548 746.2 720 788.2Z"/>
<path fill="#dacca7" stroke="#725f3e" stroke-width=".7" d="M720 134.8c-130-44.4-329-41.9-569.6-13.2L145 773.2C351 748 548 742.3 720 786Z"/>
<path fill="#dacca7" stroke="#977e5b" stroke-width=".7" d="M720 133c-130-43.5-329-41.5-565.2-13.5l-6 649.1C351 743.9 548 738.5 720 783.7Z"/>
<path fill="#dacca7" stroke="#8b7857" stroke-width=".7" d="M720 131.2C590 88.6 391 90 159.1 117.4L152.5 764C351 739.8 548 734.6 720 781.5Z"/>
<path fill="url(#fa-edges)" stroke="#c8ad85" stroke-width=".7" d="M720 130.6c-130-42.3-329-41.1-559.4-13.9l-6.8 645.8C351 738.4 548 733.3 720 780.8Z"/>
<g stroke-width=".7">
<path fill="#dacca7" stroke="#c8ad85" d="M720 136.6c130-45.3 329-42.2 574-12.9l4.8 654C1089 752.2 892 746.2 720 788.2Z"/>
<path fill="#dacca7" stroke="#725f3e" d="M720 134.8c130-44.4 329-41.9 569.6-13.2l5.4 651.6C1089 748 892 742.3 720 786Z"/>
<path fill="#dacca7" stroke="#977e5b" d="M720 133c130-43.5 329-41.5 565.3-13.5l6 649.1C1089 743.9 892 738.5 720 783.7Z"/>
<path fill="#dacca7" stroke="#8b7857" d="M720 131.2c130-42.6 329-41.2 560.9-13.8l6.6 646.6C1089 739.8 892 734.6 720 781.5Z"/>
<path fill="url(#fa-edges)" stroke="#c8ad85" d="M720 130.6c-130-42.3-329-41.1-559.4-13.9l-6.8 645.8C351 738.4 548 733.3 720 780.8Z" transform="matrix(-1 0 0 1 1440 0)"/>
</g>
<use fill="url(#fa-light)" stroke="#fff0d2" href="#fa-sheet"/>
<use fill="url(#fa-warmth)" href="#fa-sheet"/>
<use fill="url(#fa-vellum)" href="#fa-sheet" opacity=".7"/>
<g transform="matrix(-1 0 0 1 1440 0)">
<use fill="url(#fa-paper)" stroke="#fff0d2" href="#fa-sheet"/>
<use fill="url(#fa-warmth)" href="#fa-sheet"/>
<use fill="url(#fa-vellum)" href="#fa-sheet" opacity=".7"/>
</g>
<path fill="none" stroke="#594229" stroke-width="2.1" d="M720 130v650" opacity=".6"/>
<path fill="none" stroke="#997858" stroke-width=".9" d="M717 131q-1 334 1 645"/>
<path fill="none" stroke="#ffe9be" stroke-width=".8" d="m723 131-1 649" opacity=".4"/>
</g>
<g id="fa-mark">
<g filter="url(#fa-deep)" opacity=".4" transform="translate(-3 5)">
<path fill="#291805" stroke-width="0" d="M1182 106q19 0 40 4l-2 111-20-16-20 14Z"/>
</g>
<path fill="url(#fa-ribbon)" stroke="#421425" stroke-width=".8" d="M1182 106q19 0 40 4l-2 111-20-16-20 14Z"/>
<path fill="url(#fa-cloth)" stroke-width="0" d="M1182 106q19 0 40 4l-2 111-20-16-20 14Z" opacity=".5"/>
<path fill="none" stroke="#e1ac74" stroke-dasharray="2.5 2" stroke-width=".7" d="m1186 109-2 101m34-99-2 101"/>
<g transform="translate(1201 162)">
<use fill="#f2d29a" href="#fa-spark" transform="scale(1.4)"/>
<use fill="#e0b977" href="#fa-spark" transform="rotate(45)scale(.8)"/>
<circle r="2" fill="#fff1ce" stroke-width="0"/>
</g>
</g>
<g id="fa-divider">
<path fill="none" stroke="#97703a" stroke-width=".9" d="M-96 0h64M32 0h64"/>
<circle cx="-96" r="1.6" fill="#a37a38" stroke-width="0"/>
<circle cx="96" r="1.6" fill="#a37a38" stroke-width="0"/>
<circle cx="-23" r="1.8" fill="#a37a38" stroke-width="0"/>
<circle cx="23" r="1.8" fill="#a37a38" stroke-width="0"/>
<use fill="#97703a" href="#fa-spark" transform="scale(1.5)"/>
<use fill="#97703a" href="#fa-spark" transform="rotate(45)scale(.7)"/>
</g>
<g id="fa-ripple">
<use fill="#97703a" href="#fa-spark" transform="matrix(.9 0 0 .9 0 -33)"/>
<circle cx="-25" cy="-18" r="1.5" fill="#a37a38" stroke-width="0"/>
<use fill="#97703a" href="#fa-spark" transform="matrix(.4 0 0 .4 23 -25)"/>
<path fill="none" stroke="#97703a" stroke-width="1.3" d="M0-16V9m-4-4q-9 4 4 5 14-1 4-5m-19-4C-38 1-39 17 0 17 38 17 38 1 15 1m-47-3C-82 1-61 23 0 23S82 1 32-2m-96 4h-26M64 2h26"/>
<circle cx="-76" cy="9" r="1.3" fill="#a37a38" stroke-width="0"/>
<circle cx="76" cy="9" r="1.3" fill="#a37a38" stroke-width="0"/>
</g>
<linearGradient id="fa-paper">
<stop offset="0" stop-color="#cbb48c"/>
<stop offset="0" stop-color="#f0e3c7"/>
<stop offset=".1" stop-color="#f7ecd0"/>
<stop offset=".3" stop-color="#f9efd7"/>
<stop offset=".6" stop-color="#fff6df"/>
<stop offset=".8" stop-color="#f7ecd1"/>
<stop offset=".9" stop-color="#eadcbc"/>
<stop offset="1" stop-color="#d6c4a0"/>
<stop offset="1" stop-color="#af976f"/>
<stop offset="1" stop-color="#6a5138"/>
</linearGradient>
<linearGradient id="fa-light">
<stop offset="0" stop-color="#d3bc95"/>
<stop offset="0" stop-color="#f8edce"/>
<stop offset=".1" stop-color="#fffae8"/>
<stop offset=".4" stop-color="#fcf1d8"/>
<stop offset=".6" stop-color="#f9edd4"/>
<stop offset=".8" stop-color="#f3e7cb"/>
<stop offset=".9" stop-color="#e3d0ab"/>
<stop offset="1" stop-color="#d9c3a0"/>
<stop offset="1" stop-color="#715935"/>
<stop offset="1" stop-color="#36271e"/>
</linearGradient>
<linearGradient id="fa-headband">
<stop offset="0" stop-color="#0c1e34"/>
<stop offset="0" stop-color="#294765"/>
<stop offset=".7" stop-color="#18304d"/>
<stop offset=".9" stop-color="#132339"/>
<stop offset=".9" stop-color="#2b4563"/>
<stop offset="1" stop-color="#09121f"/>
</linearGradient>
<linearGradient id="fa-edges">
<stop offset="0" stop-color="#857152"/>
<stop offset=".1" stop-color="#c4ac7e"/>
<stop offset=".2" stop-color="#eedebc"/>
<stop offset=".4" stop-color="#ead5aa"/>
<stop offset=".7" stop-color="#bfab87"/>
<stop offset=".9" stop-color="#94815c"/>
<stop offset="1" stop-color="#493619"/>
</linearGradient>
<linearGradient id="fa-ribbon">
<stop offset="0" stop-color="#3d121b"/>
<stop offset=".1" stop-color="#8d3941"/>
<stop offset=".4" stop-color="#a54046"/>
<stop offset=".7" stop-color="#822837"/>
<stop offset=".9" stop-color="#6e1d31"/>
<stop offset="1" stop-color="#3c1422"/>
</linearGradient>
<pattern id="fa-vellum" width="180" height="180" patternUnits="userSpaceOnUse">
<path d="M0 0h180v180H0z" filter="url(#fa-fibers)" opacity=".3"/>
</pattern>
<pattern id="fa-cloth" width="4" height="4" patternUnits="userSpaceOnUse">
<path stroke="#060913" stroke-width=".7" d="M0 1h4M0 3h4"/>
<path stroke="#e9d29e" stroke-width=".6" d="M1 0v2m2 0v2" opacity=".5"/>
</pattern>
<filter id="fa-fibers" width="100%" height="100%" x="0" y="0" color-interpolation-filters="sRGB">
<feTurbulence baseFrequency=".63 .83" numOctaves="3" seed="11" stitchTiles="stitch" type="fractalNoise"/>
<feColorMatrix type="saturate" values="0"/>
</filter>
<filter id="fa-deep" width="200%" height="300%" x="-50%" y="-100%">
<feGaussianBlur stdDeviation="5"/>
</filter>
<path id="fa-sheet" d="M720 130c-127-42-329-41-558-14q-4 319-7 645c200-24 401-29 565 19Z"/>
<path id="fa-board" d="M720 117q-20-7-43-8-250-22-534 2-15 1-15 16l-5 650q0 15 18 15 273-24 543 4 16 5 36 5Z"/>
<radialGradient id="fa-warmth" cy=".4" r=".7">
<stop stop-color="#ffeab6" stop-opacity="0"/>
<stop offset=".7" stop-color="#eed698" stop-opacity="0"/>
<stop offset="1" stop-color="#a45b1f" stop-opacity=".2"/>
</radialGradient>
</defs></svg>`;
