// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import authored from '@/content/projects.json';
import provenance from '@/content/provenance.json';
import benchmark from '@/evidence/tachyron/record.json';
import { githubSlug } from '@/profile/snapshot';

const text = z.string().min(1).regex(/\S/, 'Enter non-blank text.');
const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const evidenceKeys = Object.keys(benchmark.sourceUrls);
const target = z.union([
  z.literal('repository'),
  z.enum(evidenceKeys),
  z.url({ protocol: /^https$/ }).refine((value) => {
    const url = URL.parse(value);
    return url && !url.username && !url.password;
  }, 'Use a credential-free HTTPS URL.'),
]);
const entry = z.strictObject({ heading: text, text });
const source = z.strictObject({ label: text, target, detail: text });
const cardSchema = z.strictObject({
  variant: z.enum(['standard', 'featured', 'portrait']),
  description: text,
  role: text,
  tech: z.array(text).min(1),
  headline: text,
  notes: z.array(entry).min(1),
  scope: text,
  sources: z.array(source).min(1),
  kind: text,
  stage: text,
  screenshot: id,
  caption: text,
  facts: z.tuple([text, text]),
  details: z.array(text).min(1),
  evidence: z.literal('tachyron-cross-device').optional(),
});
const projectSchema = z.strictObject({
  id,
  name: text,
  repository: z.strictObject({ id: z.number().int().positive(), slug: githubSlug }),
  highlighted: z.boolean(),
  recentWork: z.boolean(),
  card: cardSchema.optional(),
});
export const projectCatalogSchema = z.strictObject({
  $schema: z.literal('./projects.schema.json').optional(),
  introduction: text,
  projects: z.array(projectSchema).min(1),
});

const screenshots = new Map(
  provenance.project_screenshots.map((item) => [item.name, item]),
);
if (screenshots.size !== provenance.project_screenshots.length)
  throw new Error('Project screenshot identities must be unique.');

/** Resolve the same provenance entry for catalog validation and rendering. */
export function projectScreenshot(name: string) {
  return screenshots.get(name);
}

function recordId(input: unknown, index: PropertyKey | undefined) {
  if (typeof index !== 'number' || !input || typeof input !== 'object') return '';
  if (!('projects' in input) || !Array.isArray(input.projects)) return '';
  const record: unknown = input.projects[index];
  if (!record || typeof record !== 'object' || !('id' in record)) return '';
  return typeof record.id === 'string' ? ' (' + JSON.stringify(record.id) + ')' : '';
}

type Project = z.infer<typeof projectSchema>;
type Report = (field: string, message: string) => void;

function checkCard({ repository, highlighted, card }: Project, report: Report) {
  if (!card) {
    if (highlighted) report('card', 'Provide card content for a highlighted project.');
    return;
  }
  if (!projectScreenshot(card.screenshot))
    report('card.screenshot', 'Choose an image key from src/content/provenance.json.');
  if (
    card.evidence &&
    (repository.id !== 1424011579 ||
      repositoryOwnerPrefix(repository.slug) !== 'yoruxyv/')
  )
    report(
      'card.evidence',
      'The historical benchmark belongs to the approved Tachyron repository.',
    );
  if (
    !card.evidence &&
    card.sources.some(({ target: link }) => evidenceKeys.includes(link))
  )
    report(
      'card.sources',
      'Benchmark source keys require a historical evidence reference.',
    );
}

function repeated<T>(seen: Set<T>, value: T) {
  const alreadySeen = seen.has(value);
  seen.add(value);
  return alreadySeen;
}

function checkProjects(projects: Project[]) {
  const ids = new Set<string>();
  const repoIds = new Set<number>();
  const slugs = new Set<string>();
  const variants = new Set<string>();
  const errors: string[] = [];
  for (const project of projects) {
    const { id, repository, highlighted, card } = project;
    const report = (field: string, message: string) =>
      errors.push(`src/content/projects.json · ${id} · ${field} · ${message}`);
    if (repeated(ids, id)) report('id', 'Use a unique editorial ID.');
    if (repeated(repoIds, repository.id))
      report('repository.id', 'This repository ID is already used.');
    if (repeated(slugs, repository.slug.toLowerCase()))
      report('repository.slug', 'This repository slug is already used.');
    if (highlighted && card?.variant === 'featured' && repeated(variants, card.variant))
      report('card.variant', 'Choose at most one highlighted featured card.');
    checkCard(project, report);
  }
  if (errors.length) throw new Error(errors.join('\n'));
}

/**
 * Validate untrusted JSON and cross-project constraints before selecting cards.
 * @throws For malformed entries or inconsistent project definitions.
 */
export function parseProjectCatalog(input: unknown) {
  const parsed = projectCatalogSchema.safeParse(input);
  if (!parsed.success)
    throw new Error(
      parsed.error.issues
        .map(
          ({ path, message }) =>
            `src/content/projects.json · ${path.join('.') || 'catalog'}${recordId(input, path[1])} · ${message}`,
        )
        .join('\n'),
    );
  checkProjects(parsed.data.projects);
  return parsed.data;
}

/** Extract a case-insensitive owner boundary including the slash from owner/repo. */
export function repositoryOwnerPrefix(slug: string) {
  return slug.slice(0, slug.indexOf('/') + 1).toLowerCase();
}

/**
 * Separate display cards from repositories approved for observation.
 * A recent-work project need not have a highlighted card.
 */
export function selectProjects(definition: ReturnType<typeof parseProjectCatalog>) {
  const highlighted = definition.projects.flatMap((project) =>
    project.highlighted && project.card ? [{ ...project, card: project.card }] : [],
  );
  return {
    highlighted,
    approved: definition.projects.filter(
      (project) => project.highlighted || project.recentWork,
    ),
    recent: definition.projects.filter((project) => project.recentWork),
    featured: highlighted.find((project) => project.card.variant === 'featured'),
  };
}

export const projectDefinition = parseProjectCatalog(authored);
export const projectSelections = selectProjects(projectDefinition);

/** Catalog decisions, including recentWork: false, take precedence over discovery. */
export function isUnlistedRepository(id: number, slug: string) {
  return !projectDefinition.projects.some(
    ({ repository }) =>
      repository.id === id || repository.slug.toLowerCase() === slug.toLowerCase(),
  );
}
