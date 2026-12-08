export const repositories = {
  tachyron: { id: 1424011579, slug: 'Yoruxyv/tachyron' },
  semantix: { id: 1300138574, slug: 'Yoruxyv/semantix' },
  repoditor: { id: 1325243527, slug: 'Yoruxyv/RepoDitor' },
  pangankita: { id: 1376730145, slug: 'PanganKita-Labs/android' },
} as const;

export function repositoryOwnerPrefix(slug: string) {
  return slug.slice(0, slug.indexOf('/') + 1).toLowerCase();
}

export function repositoryByProject(id: string) {
  const repository = Object.entries(repositories).find(
    ([project]) => project === id,
  )?.[1];
  if (!repository) throw new Error('Curated project lacks a repository identity.');
  return repository;
}
