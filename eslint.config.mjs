// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import sonar from 'eslint-plugin-sonarjs';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

const typedRules = {
  '@typescript-eslint/no-floating-promises': [
    'error',
    { ignoreVoid: false, ignoreIIFE: false },
  ],
  '@typescript-eslint/consistent-type-imports': 'error',
  '@typescript-eslint/no-unsafe-type-assertion': 'error',
  '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
};

export default defineConfig(
  globalIgnores([
    '.astro/**',
    'dist/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    '.quality/**',
  ]),
  js.configs.recommended,
  astro.configs['flat/recommended'],
  {
    files: ['**/*.{ts,mjs}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: typedRules,
  },
  {
    files: ['**/*.astro'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.astro'],
        project: './tsconfig.json',
      },
    },
    rules: {
      ...typedRules,
      'no-restricted-syntax': [
        'error',
        {
          selector: 'AstroFragment ImportExpression',
          message:
            'Move template imports to Astro frontmatter so the dependency graph can check them.',
        },
        {
          selector:
            'AstroFragment CallExpression[callee.object.meta.name="import"][callee.computed=false][callee.property.name=/^glob/]',
          message: 'Replace template globs with explicit imports in Astro frontmatter.',
        },
      ],
    },
  },
  {
    files: ['**/*.{js,mjs,ts,astro}'],
    plugins: { sonarjs: sonar },
    rules: {
      'sonarjs/cognitive-complexity': ['error', 15],
      'sonarjs/no-identical-expressions': 'error',
      'sonarjs/no-identical-functions': 'error',
      'sonarjs/no-inverted-boolean-check': 'error',
      'sonarjs/no-redundant-jump': 'error',
      'sonarjs/no-useless-catch': 'error',
    },
  },
  {
    files: ['scripts/**/*.ts'],
    rules: { 'sonarjs/no-nested-functions': ['error', { threshold: 4 }] },
  },
  {
    files: ['src/browser/**/*.{ts,js}', 'src/sky/**/*.{ts,js}'],
    ignores: ['src/sky/build/**', 'src/sky/moonkeeper/moonkeeper-paths.ts'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: [
      '**/*.mjs',
      '*.ts',
      'scripts/**/*.ts',
      'tests/**/*.ts',
      '**/*.astro',
      'src/contributions/load.ts',
      'src/sky/build/**',
      'src/sky/moonkeeper/moonkeeper-paths.ts',
    ],
    languageOptions: { globals: globals.node },
  },
);
