// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { ESLint, Linter } from 'eslint';
import { expect, it } from 'vitest';

const filename = 'src/pages/index.astro';
const config = await new ESLint().calculateConfigForFile(filename);

it('limits the dynamic import restriction to Astro render expressions', () => {
  const rule = config?.rules?.['no-restricted-syntax'];
  if (!config || !rule) throw Error('Missing Astro import restriction');
  expect(rule[0]).toBe(2);
  // Use the configured parser and selector without building a type graph for each snippet.
  const options: Linter.LanguageOptions = config.languageOptions;
  const linter = new Linter();
  const diagnostics = (text: string) => {
    const messages = linter.verify(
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
  };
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
