// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { describe, expect, it } from 'vitest';
import authored from '@/content/projects.json';
import { parseProjectCatalog, selectProjects } from '@/projects/definition';

function fixture() {
  const copy = structuredClone(authored);
  const [tachyron, semantix, repoditor, pangankita] = copy.projects;
  if (!tachyron?.card || !semantix?.card || !repoditor?.card || !pangankita?.card)
    throw new Error('Expected the baseline project records.');
  return { copy, tachyron, semantix, repoditor, pangankita };
}

describe('authored project catalog', () => {
  it('adds a fifth highlight and uses the order of records', () => {
    const { copy, semantix } = fixture();
    const added = {
      ...semantix,
      id: 'fifth-project',
      name: 'Fifth project',
      repository: { id: 123, slug: 'sample/fifth-project' },
      recentWork: false,
    };
    copy.projects = [added, ...copy.projects.reverse()];
    const result = selectProjects(parseProjectCatalog(copy));
    expect(result.highlighted.map(({ id }) => id)).toEqual([
      'fifth-project',
      'pangankita',
      'repoditor',
      'semantix',
      'tachyron',
    ]);
    expect(result.recent.some(({ id }) => id === added.id)).toBe(false);
  });

  it('shows three highlights with an independent activity set and a new featured card', () => {
    const { copy, tachyron, semantix, pangankita } = fixture();
    tachyron.highlighted = false;
    semantix.recentWork = false;
    pangankita.card.variant = 'featured';
    const result = selectProjects(parseProjectCatalog(copy));
    expect(result.highlighted.map(({ id }) => id)).toEqual([
      'semantix',
      'repoditor',
      'pangankita',
    ]);
    expect(result.recent.map(({ id }) => id)).toEqual([
      'tachyron',
      'repoditor',
      'pangankita',
    ]);
    expect(result.featured?.id).toBe('pangankita');
    expect(result.featured?.card.evidence).toBeUndefined();
  });

  it('rejects invalid records with a filename, record and field', () => {
    const { copy, tachyron, semantix } = fixture();
    semantix.id = tachyron.id;
    semantix.repository.id = tachyron.repository.id;
    semantix.card.variant = 'featured';
    semantix.card.screenshot = 'missing';
    expect(() => parseProjectCatalog(copy)).toThrow(
      /projects\.json · tachyron · id · Use a unique/,
    );
    expect(() => parseProjectCatalog(copy)).toThrow(
      /card\.screenshot · Choose an image key/,
    );
    expect(() => parseProjectCatalog(copy)).toThrow(
      /card\.variant · Choose at most one/,
    );
    expect(() => parseProjectCatalog(copy)).toThrow(
      /repository\.id · This repository ID/,
    );
  });

  it('rejects invalid source URLs, unknown fields and evidence on another repository', () => {
    const { copy, tachyron, semantix } = fixture();
    semantix.card.sources[0] = {
      label: 'Bad URL',
      detail: 'Example',
      target: 'https://u:p@example.test',
    };
    expect(() => parseProjectCatalog(copy)).toThrow(
      /projects\.1\.card\.sources\.0\.target \("semantix"\)/,
    );
    expect(() => parseProjectCatalog({ ...copy, misspelled: true })).toThrow(
      /Unrecognized key/,
    );
    tachyron.repository.id = 123;
    const validSources = fixture().copy.projects;
    expect(() =>
      parseProjectCatalog({ ...copy, projects: [tachyron, ...validSources.slice(1)] }),
    ).toThrow(/tachyron · card\.evidence · The historical benchmark belongs/);
  });
});
