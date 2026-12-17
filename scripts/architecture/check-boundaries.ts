// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { isBuiltin } from 'node:module';
import { readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { CompilerOptions } from 'typescript';
import {
  moduleReferencesIn,
  moduleResolution,
  readCompilerOptions,
  walk,
  withoutSpecifierSuffix,
} from './imports';

const root = fileURLToPath(new URL('../../', import.meta.url));
function isBrowserModule(path: string) {
  return (
    path.startsWith('src/browser/') ||
    /^src\/sky\/(?!build\/|moonkeeper\/moonkeeper-paths\.ts$)(?!.*\.d\.ts$).+\.ts$/.test(
      path,
    ) ||
    /^src\/(?:profile|projects|contributions|evidence)\/[^/]+\.browser\.ts$/.test(path)
  );
}
const skyMedia =
  /^src\/sky\/(?:audio\/(?:kitten\.wav|music\/[^/]+\.ogg|environment\/[^/]+\.mp3)|(?:train|wind)\/recordings\/[^/]+\.mp3)$/;
const shared = /^src\/shared\//;
// CLI entrypoints orchestrate acquisition and can read build-time snapshots.
const acquisition =
  /^scripts\/github\/(?!(?:activity|contributions|profile)\/sync\.ts$)/;
const acquisitionForbidden = [
  /^src\/(?:browser|sky|components|pages)\//,
  /^src\/content\/(?!projects\.json$|provenance\.json$)/,
  /^src\/evidence\/(?!tachyron\/record\.json$)/,
  /^src\/profile\/(?!(?:identity|snapshot)\.ts$)/,
  /^src\/projects\/(?!definition\.ts$)/,
  /^src\/contributions\/load\./,
  /^src\/activity\/(?!model\.ts$)/,
];
const portable = new Map<string, Set<string>>([
  ['src/contributions/model.ts', new Set(['zod', 'src/profile/identity.ts'])],
  ['src/profile/identity.ts', new Set()],
  ['src/profile/snapshot.ts', new Set(['zod', 'src/profile/identity.ts'])],
  [
    'src/projects/definition.ts',
    new Set([
      'zod',
      'src/content/projects.json',
      'src/content/provenance.json',
      'src/evidence/tachyron/record.json',
      'src/profile/snapshot.ts',
    ]),
  ],
  ['src/activity/model.ts', new Set(['zod'])],
]);

type Edge = {
  to: string;
  client: boolean;
  typeOnly: boolean;
  authored: boolean;
  dynamic: boolean;
  line: number;
};
type Graph = Map<string, Edge[]>;
type Violation = (edge: Edge, owner: string) => string | undefined;

function relativePath(project: string, file: string) {
  return relative(project, file).split(sep).join('/');
}

function checkCycles(graph: Graph, errors: Set<string>) {
  const visited = new Set<string>();
  const active = new Set<string>();

  function visit(file: string) {
    if (active.has(file)) {
      const chain = [...active];
      errors.add(
        'Circular authored imports: ' +
          [...chain.slice(chain.indexOf(file)), file].join(' → '),
      );
      return;
    }
    if (visited.has(file)) return;
    active.add(file);
    for (const edge of graph.get(file) ?? []) {
      if (edge.authored) visit(edge.to);
    }
    active.delete(file);
    visited.add(file);
  }

  for (const file of graph.keys()) visit(file);
}

function checkReachable(
  graph: Graph,
  path: string[],
  edges: Edge[],
  seen: Set<string>,
  errors: Set<string>,
  reason: Violation,
) {
  const from = path.at(-1) ?? '';
  for (const edge of edges) {
    if (edge.typeOnly) continue;
    const violation = reason(edge, from);
    if (violation) {
      errors.add(
        `${violation}: ${[...path, edge.to].join(' → ')} (${from}:${edge.line})`,
      );
      continue;
    }
    if (!edge.authored || seen.has(edge.to)) continue;
    seen.add(edge.to);
    const next = (graph.get(edge.to) ?? []).filter((reference) => !reference.client);
    checkReachable(graph, [...path, edge.to], next, seen, errors, reason);
  }
}

function clientViolation(edge: Edge, from: string) {
  if (!edge.authored && edge.to !== 'astro:env/client')
    return 'Unapproved browser dependency';
  if (
    edge.authored &&
    ((!isBrowserModule(edge.to) && !shared.test(edge.to) && !skyMedia.test(edge.to)) ||
      edge.to.endsWith('.astro'))
  )
    return 'Build-time dependency in browser';
  if (
    from.startsWith('src/sky/') &&
    edge.to.startsWith('src/browser/') &&
    edge.to !== 'src/browser/dialogs.ts'
  ) {
    return 'Renderer imports a browser controller';
  }
  return undefined;
}

function checkPolicy(
  graph: Graph,
  errors: Set<string>,
  entries: (file: string, edges: Edge[]) => Edge[],
  reason: Violation,
) {
  const seen = new Set<string>();
  for (const [file, edges] of graph)
    checkReachable(graph, [file], entries(file, edges), seen, errors, reason);
}

function clientEntries(file: string, edges: Edge[]) {
  return isBrowserModule(file) ? edges : edges.filter((edge) => edge.client);
}

function frontmatterEntries(file: string, edges: Edge[]) {
  return file.endsWith('.astro') ? edges.filter((edge) => !edge.client) : [];
}

function acquisitionEntries(file: string, edges: Edge[]) {
  return acquisition.test(file) ? edges : [];
}

const scenes = ['atlas', 'moonkeeper', 'nursery', 'train', 'visitor', 'wind'];
const skyOwners = new Set([
  ...scenes,
  'audio',
  'build',
  'core',
  'experience',
  'night',
  'painting',
  'village',
]);
const loader = 'experience/experience-loader.ts';
const deferred = new Map<string, string>([
  ...scenes.map((name) => [name + '/' + name + '.ts', loader] as const),
  ['experience/experience.ts', loader],
  ['audio/sound.ts', loader],
  ['audio/environment.ts', 'audio/sound.ts'],
  ['audio/music.ts', 'audio/soundscape.ts'],
  ['audio/soundscape.ts', 'src/browser/start.ts'],
  ['night/encounters.ts', 'night/night.ts'],
  ['wind/wind-audio.ts', 'wind/wind.ts'],
  ['train/train-audio.ts', 'train/train.ts'],
]);
const recordingOwners = new Map([
  ['audio/environment', 'audio/environment.ts'],
  ['audio/music', 'audio/music.ts'],
  ['audio', 'audio/soundscape.ts'],
  ['train/recordings', 'train/train-recordings.ts'],
  ['wind/recordings', 'wind/wind-recordings.ts'],
]);

function skyViolation(from: string, edge: Edge) {
  const source = from.replace(/^src\/sky\//, '');
  const target = edge.to.slice('src/sky/'.length);
  if (scenes.includes(source.split('/')[0] ?? '') && target.startsWith('village/'))
    return 'Experience imports village';
  const entry = deferred.get(target);
  if (entry && !edge.typeOnly && (entry !== source || !edge.dynamic))
    return 'Invalid deferred entry';
  if (
    skyMedia.test(edge.to) &&
    recordingOwners.get(target.slice(0, target.lastIndexOf('/'))) !== source
  )
    return 'Private audio resource';
  return privateScene(source, target, entry);
}

function privateScene(source: string, target: string, entry: string | undefined) {
  const [owner] = target.split('/');
  if (!owner || !scenes.includes(owner) || source.startsWith(owner + '/')) return;
  if (entry && source === loader) return;
  if (source === 'build/scene-content.ts' && target.endsWith('Scene.astro')) return;
  if (
    source === 'village/VillageScenes.astro' &&
    [owner + '/' + owner + '.css', owner + '/' + owner + '.webp'].includes(target)
  )
    return;
  return 'Private experience dependency';
}

function checkSky(from: string, edges: Edge[], errors: Set<string>) {
  if (!from.startsWith('src/')) return;
  const owner = from.split('/')[2] ?? '';
  if (from.startsWith('src/sky/') && !skyOwners.has(owner))
    errors.add('Unknown sky owner: ' + from);
  for (const edge of edges) {
    if (!edge.to.startsWith('src/sky/')) continue;
    const reason = skyViolation(from, edge);
    if (reason) errors.add(reason + ': ' + from + ' → ' + edge.to);
  }
}

function enforceOwnership(graph: Graph, errors: Set<string>) {
  checkPolicy(graph, errors, clientEntries, clientViolation);
  checkPolicy(graph, errors, frontmatterEntries, (edge) =>
    isBrowserModule(edge.to) ? 'Browser dependency in Astro frontmatter' : undefined,
  );
  checkPolicy(graph, errors, acquisitionEntries, (edge) =>
    acquisitionForbidden.some((rule) => rule.test(edge.to))
      ? 'UI or content dependency in GitHub acquisition'
      : undefined,
  );

  checkPortable(graph, errors);
}

function checkPortable(graph: Graph, errors: Set<string>) {
  for (const [contract, allowed] of portable) {
    const forbidden = (graph.get(contract) ?? []).filter(
      (edge) => !edge.typeOnly && !allowed.has(edge.to),
    );
    for (const edge of forbidden)
      errors.add('Non-portable contract dependency: ' + contract + ' → ' + edge.to);
  }
}

async function readEdges(
  file: string,
  project: string,
  options: CompilerOptions,
  errors: Set<string>,
) {
  const text = await readFile(file, 'utf8');
  const owner = relativePath(project, file);
  const edges: Edge[] = [];
  for (const reference of moduleReferencesIn(text, file)) {
    const line = text.slice(0, reference.start).split('\n').length;
    const value = withoutSpecifierSuffix(reference.value ?? '');
    if (!value) {
      errors.add(`Non-literal module reference: ${owner}:${line}`);
      continue;
    }
    const specifier =
      reference.attribute && value.startsWith('/')
        ? resolve(project, 'public', value.slice(1))
        : value;
    const target = isBuiltin(specifier)
      ? specifier
      : moduleResolution(specifier, file, options, project);
    if (!target) {
      errors.add(`Unresolved dependency ${value}: ${owner}:${line}`);
      continue;
    }
    const path = isAbsolute(target) ? relativePath(project, target) : target;
    const authored =
      isAbsolute(target) &&
      !path.startsWith('../') &&
      !path.startsWith('node_modules/');
    edges.push({
      to: authored ? path : value,
      authored,
      dynamic: reference.dynamic === true,
      line,
      client: reference.client,
      typeOnly: reference.typeOnly,
    });
  }
  return edges;
}

/**
 * Trace authored dependencies rooted at the project directory and return
 * diagnostics for forbidden crossings and cycles.
 */
export async function boundaryViolations(project = root) {
  const options = readCompilerOptions(project);
  const files = await walk(project);
  const graph: Graph = new Map();
  const errors = new Set<string>();
  for (const file of files) {
    const owner = relativePath(project, file);
    const edges = await readEdges(file, project, options, errors);
    checkSky(owner, edges, errors);
    graph.set(owner, edges);
  }
  checkCycles(graph, errors);
  enforceOwnership(graph, errors);
  return [...errors].sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = await boundaryViolations();
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('Authored imports respect Astro build and browser boundaries.');
}
