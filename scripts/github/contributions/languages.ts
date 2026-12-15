// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { posix } from 'node:path';
import registry from './linguist/registry.json' with { type: 'json' };

const filenames = new Map(Object.entries(registry.filenames));
const extensions = new Map(Object.entries(registry.extensions));
const interpreters = new Map(Object.entries(registry.interpreters));

function byExtension(name: string) {
  for (let dot = name.indexOf('.', 1); dot !== -1; dot = name.indexOf('.', dot + 1)) {
    const candidates = extensions.get(name.slice(dot));
    if (candidates) return candidates;
  }
  return undefined;
}

function firstLine(patch: string | undefined) {
  if (!patch) return undefined;
  const [header, ...lines] = patch.split('\n');
  const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(header ?? '');
  if (hunk?.[2] === '1') return lines.find((line) => /^[+ ]/.test(line))?.slice(1);
  if (hunk?.[1] === '1' && hunk[2] === '0')
    return lines.find((line) => /^[- ]/.test(line))?.slice(1);
  return undefined;
}

function byInterpreter(patch: string | undefined) {
  const line = firstLine(patch);
  if (!line?.startsWith('#!')) return undefined;
  const [binary, ...args] = line.slice(2).trim().split(/\s+/);
  if (!binary) return undefined;
  const command = posix.basename(binary);
  const interpreter =
    command === 'env'
      ? args.find((arg) => !arg.startsWith('-') && !arg.includes('='))
      : command;
  if (!interpreter) return undefined;
  const name = interpreter.toLowerCase();
  return interpreters.get(name) ?? interpreters.get(name.replace(/\d+(?:\.\d+)*$/, ''));
}

/**
 * Return all Linguist candidates for a repository-relative POSIX path.
 * Use the optional patch for interpreter evidence only when neither filename
 * nor extension matched. No evidence yields an empty array.
 */
export function detectLanguages(path: string, patch?: string) {
  const name = posix.basename(path).toLowerCase();
  const ids = filenames.get(name) ?? byExtension(name) ?? byInterpreter(patch) ?? [];
  return ids.flatMap((id) => {
    const language = registry.languages[id];
    return language ? [language] : [];
  });
}
