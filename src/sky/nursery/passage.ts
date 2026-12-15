// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { Creation } from './nursery-formation';

/** Update SVG references and map normalized variation to a tint within eleven degrees. */
export function selectShape(node: SVGSVGElement, kind: string, variation: number) {
  const name = `#creation-${kind}`;
  node.querySelector('.disc use')?.setAttribute('href', name);
  node.querySelector('.core')?.setAttribute('href', name + '-core');
  node.style.setProperty('--tint', `${variation * 22 - 11}deg`);
}

/**
 * Prepare a detached SVG for the selected creation in the hero's village.
 * @param x - Horizontal origin in viewport CSS pixels.
 * @param y - Vertical origin in viewport CSS pixels.
 * @param appearance - Trusted preview style declarations copied into the SVG.
 * @returns Parent, stamp and animated body, or undefined if the template,
 * village geometry or visible area cannot support the flight.
 */
export function passage(
  hero: HTMLElement,
  x: number,
  y: number,
  kind: Creation,
  appearance: string,
) {
  const template = document.querySelector<HTMLTemplateElement>('#release-' + kind);
  const stamp = template?.content.firstElementChild?.cloneNode(true);
  if (!(stamp instanceof SVGSVGElement)) return undefined;
  // The passage starts at the moving Nursery pane in painting coordinates.
  const parent = hero.querySelector('#village');
  const body = stamp.querySelector<SVGGElement>('.painted-creation');
  if (!parent || !body) return undefined;
  const box = parent.getBoundingClientRect();

  // Match the preview in screen space, then let the painting carry it.
  if (!box.width || box.bottom <= 86 || box.top >= innerHeight) return undefined;
  const view = stamp.viewBox.baseVal;
  const ratio = box.width / view.width;
  const top = box.top - view.y * ratio;
  // Leave room for the header on shallow screens. Scale about the window.
  const scale = Math.min(ratio, Math.max(0.15, (top - 96) / 900));
  stamp.style.scale = String(scale / ratio);
  body.style.cssText =
    appearance +
    `;--unit:${1 / scale};--from:${(x - box.left + view.x * ratio) / scale}px ${(y - top) / scale}px`;

  return { parent, stamp, body };
}
