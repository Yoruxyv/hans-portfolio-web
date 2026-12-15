// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import * as simpleIcons from 'simple-icons';
import { titleToSlug } from 'simple-icons/sdk';

const icons = new Map(Object.values(simpleIcons).map((icon) => [icon.slug, icon]));
const aliases = new Map([
  ['nodejs', 'nodedotjs'],
  // The SDK strips #, which would point the C# label at the C logo.
  ['c#', 'csharp'],
]);
const recoloringRestricted = new Set(['dart', 'flutter']);
const codeGlyph =
  'M8.5 6 2 12l6.5 6 1.4-1.5L5.1 12l4.8-4.5L8.5 6Zm7 0-1.4 1.5 4.8 4.5-4.8 4.5 1.4 1.5L22 12l-6.5-6ZM13 4h2l-4 16H9l4-16Z';

/** Resolve a display label against the local icon inventory for static rendering. */
export function resolveTechnologyIcon(label: string) {
  const name = label.trim().toLowerCase();
  const slug = aliases.get(name) ?? titleToSlug(name);
  return recoloringRestricted.has(slug) ? { slug, path: codeGlyph } : icons.get(slug);
}
