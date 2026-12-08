import provenance from '@/content/provenance.json';
import record from '@/evidence/tachyron/record.json';
import { loadProfile } from '@/profile/load';
import curated from './projects.json';
import { repositoryByProject } from './repositories';

const screenshots = new Map(
  provenance.project_screenshots.map((item) => [item.name, item]),
);
const evidenceSources = new Map(Object.entries(record.sourceUrls));

function sourceUrl(target: string, repository: string) {
  if (target === 'repository') return repository;
  const evidence = evidenceSources.get(target);
  if (evidence) return evidence;
  const link = URL.parse(target);
  if (link?.protocol === 'https:' && !link.username && !link.password) return target;
  throw new Error('Unknown project source target.');
}

function projectImage(id: string) {
  const screenshot = screenshots.get(id);
  if (!screenshot) throw new Error('No screenshot provenance for project ' + id);
  return screenshot;
}

if (screenshots.size !== provenance.project_screenshots.length)
  throw new Error('Project screenshot identities must be unique.');
if (new Set(curated.map((project) => project.id)).size !== curated.length)
  throw new Error('Curated project identities must be unique.');

const live = await loadProfile(process.env.PORTFOLIO_REQUIRE_LIVE === '1');

export const projects = curated.map((project) => {
  const definition = repositoryByProject(project.id);
  const current = live?.repositories.find((item) => item.id === definition.id);
  const repo = 'https://github.com/' + (current?.slug ?? definition.slug);
  return {
    ...project,
    repo,
    image: projectImage(project.id),
    sources: project.sources.map((source) => ({
      label: source.label,
      detail: source.detail,
      url: sourceUrl(source.target, repo),
    })),
  };
});
