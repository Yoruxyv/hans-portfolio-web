// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { ESLint, Linter } from 'eslint';
import { expect, it } from 'vitest';
import { moduleReferencesIn } from '../../../scripts/architecture/imports';

const filename = 'src/pages/index.astro';
const config = await new ESLint().calculateConfigForFile(filename);

function diagnostics(text: string) {
  const rule = config?.rules?.['no-restricted-syntax'];
  if (!config || !rule) throw Error('Missing Astro import restriction');
  expect(rule[0]).toBe(2);
  // Use the configured parser and selector without building a type graph for each snippet.
  const options: Linter.LanguageOptions = config.languageOptions;
  const messages = new Linter().verify(
    text,
    {
      files: ['**/*.astro'],
      languageOptions: {
        ...options,
        parserOptions: { ...options.parserOptions, project: false },
      },
      rules: { 'no-restricted-syntax': rule },
    },
    { filename },
  );
  return messages.map((m) => [m.ruleId, m.line]);
}

it('limits the dynamic import restriction to Astro render expressions', () => {
  const render = [
    "{await import('node:fs')}",
    '<p title={import(path)}></p>',
    "<div {...await import('./data')}/>",
    '{items.map(entry => <b>{import(entry)}</b>)}',
  ];
  expect(diagnostics(render.join('\n'))).toEqual(
    [1, 2, 3, 4].map((line) => ['no-restricted-syntax', line]),
  );
  const valid = [
    '---',
    "const resource = await import('node:fs');",
    '---',
    '<p>{typeof resource}</p>',
    "<script>import('./browser')</script>",
    `<script type="application/json">"import('node:fs')"</script>`,
    `<span>{"import('example')"}</span>`,
  ];
  expect(diagnostics(valid.join('\n'))).toEqual([]);
});

it('rejects template globs while leaving build and client globs to dependency checks', () => {
  const render = [
    "{import.meta.glob('./*.ts', { eager: true })}",
    "{import.meta.glob('./*.ts')}",
    "<p data-items={import.meta.glob('./*.ts')}></p>",
    "<div {...import.meta.glob('./*.ts')} />",
  ];
  expect(diagnostics(render.join('\n'))).toEqual(
    [1, 2, 3, 4].map((line) => ['no-restricted-syntax', line]),
  );
  const otherPhases = [
    '---',
    "const items = import.meta.glob('./*.ts', { eager: true });",
    '---',
    "<script>const views = import.meta.glob('./*.ts');</script>",
    "{assets.glob('./*.ts')}",
    `<span>{"import.meta.glob('./*.ts')"}</span>`,
  ].join('\n');
  expect(diagnostics(otherPhases)).toEqual([]);
  expect(moduleReferencesIn(otherPhases, filename).map((ref) => ref.client)).toEqual([
    false,
    true,
  ]);
});
