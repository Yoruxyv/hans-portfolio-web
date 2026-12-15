// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parse } from '@astrojs/compiler/sync';
import type { Node as AstroNode } from '@astrojs/compiler/types';
import stylelint from 'stylelint';
import { walk } from '../architecture/imports';

type StyleBlock = { code: string; line: number };

type AstroElement = Extract<AstroNode, { type: 'element' }>;

function blockStyle(node: AstroElement): StyleBlock[] {
  if (node.name !== 'style') return [];
  const child = node.children[0];
  if (child?.type !== 'text' || !child.value.trim()) return [];
  return [{ code: child.value, line: child.position?.start.line ?? 1 }];
}

function inlineStyle(attribute: AstroElement['attributes'][number]): StyleBlock[] {
  if (
    attribute.name !== 'style' ||
    attribute.kind !== 'quoted' ||
    !attribute.value.trim()
  )
    return [];
  return [
    {
      code: ':root { ' + attribute.value + ' }',
      line: attribute.position?.start.line ?? 1,
    },
  ];
}

function astroStyles(input: string): StyleBlock[] {
  const blocks: StyleBlock[] = [];
  const { ast } = parse(input, { position: true });

  function visit(node: AstroNode) {
    if (node.type === 'element')
      blocks.push(...blockStyle(node), ...node.attributes.flatMap(inlineStyle));
    if ('children' in node) node.children.forEach(visit);
  }

  visit(ast);
  return blocks;
}

const options = { formatter: 'string', maxWarnings: 0 } as const;
const styles = await stylelint.lint({ ...options, files: 'src/**/*.css' });
const results = [styles];
const source = fileURLToPath(new URL('../../src/', import.meta.url));

for (const file of (await walk(source)).filter((path) => path.endsWith('.astro'))) {
  for (const { code, line } of astroStyles(await readFile(file, 'utf8'))) {
    results.push(
      await stylelint.lint({
        ...options,
        code: '\n'.repeat(line - 1) + code,
        codeFilename: file,
      }),
    );
  }
}

for (const result of results) {
  if (result.report.trim()) process.stderr.write(result.report);
}

if (results.some((result) => result.errored || result.maxWarningsExceeded))
  process.exitCode = 1;
