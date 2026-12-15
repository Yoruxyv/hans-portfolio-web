// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { siDart, siFlutter } from 'simple-icons';
import { expect, it } from 'vitest';
import projectContent from '@/content/projects.json';
import { resolveTechnologyIcon } from '@/projects/technology-icon';
import { approvedTechnologies } from '../../fixtures/approved-technologies';

const curated = new Set(
  projectContent.projects
    .filter(({ highlighted }) => highlighted)
    .flatMap(({ card }) => card.tech),
);

it('resolves all seven approved technology marks', () => {
  for (const label of approvedTechnologies) {
    expect(resolveTechnologyIcon(label)?.path, label).toBeTruthy();
  }
});

it('automatically resolves a library mark for a technology absent from the project data', () => {
  expect(curated.has('PostgreSQL')).toBe(false);
  expect(resolveTechnologyIcon('PostgreSQL')?.slug).toBe('postgresql');
});

it('uses the same neutral geometry for both brand recoloring restrictions', () => {
  const dart = resolveTechnologyIcon(siDart.title);
  const flutter = resolveTechnologyIcon(siFlutter.title);
  expect(dart?.path).toBeTruthy();
  expect(dart?.path).toBe(flutter?.path);
  expect(dart?.path).not.toBe(siDart.path);
  expect(flutter?.path).not.toBe(siFlutter.path);
});

it.each([
  ['  TYPE Script ', 'typescript'],
  ['Fast API', 'fastapi'],
  ['Vue.js', 'vuedotjs'],
  ['C++', 'cplusplus'],
  ['NodeJS', 'nodedotjs'],
])('resolves %s to its canonical icon', (label, slug) => {
  expect(resolveTechnologyIcon(label)?.slug).toBe(slug);
});

it.each(['Imaginary Project Technology', 'C#', '', '  '])(
  'leaves %s available for a text-only fallback',
  (label) => {
    expect(resolveTechnologyIcon(label)).toBeUndefined();
  },
);
