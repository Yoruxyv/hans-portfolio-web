// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import provenance from '@/content/provenance.json';
import benchmark from '@/evidence/tachyron/record.json';
import { loadProfile } from '@/profile/load';
import { projectSelections } from './definition';

const screenshots = new Map(
  provenance.project_screenshots.map((item) => [item.name, item]),
);
const evidenceSources = new Map(Object.entries(benchmark.sourceUrls));

if (screenshots.size !== provenance.project_screenshots.length)
  throw new Error('Project screenshot identities must be unique.');

const live = await loadProfile(process.env.PORTFOLIO_REQUIRE_LIVE === '1');
const slugs = new Map(live?.repositories.map(({ id, slug }) => [id, slug]));
const repositoryUrl = ({ id, slug }: { id: number; slug: string }) =>
  'https://github.com/' + (slugs.get(id) ?? slug);

export const projects = projectSelections.highlighted.map(
  ({ id, name, card, repository }) => {
    const repo = repositoryUrl(repository);
    const image = screenshots.get(card.screenshot);
    if (!image) throw new Error('No screenshot provenance for project ' + id);
    return {
      ...card,
      id,
      name,
      repo,
      image,
      sources: card.sources.map(({ label, detail, target }) => ({
        label,
        detail,
        url: target === 'repository' ? repo : (evidenceSources.get(target) ?? target),
      })),
    };
  },
);

export const recentProjects = new Map(
  projectSelections.recent.map(({ name, repository }) => [
    repository.id,
    { name, repo: repositoryUrl(repository) },
  ]),
);
