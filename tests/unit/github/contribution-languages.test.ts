// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import { classify } from '../../../scripts/github/contributions/classify';
import { detectLanguages } from '../../../scripts/github/contributions/languages';

it.each([
  ['src/main.zig', 'Zig'],
  ['app/main.swift', 'Swift'],
  ['lib/worker.ex', 'Elixir'],
  ['app/main.cbl', 'COBOL'],
  ['app/main.adb', 'Ada'],
  ['src/parser.hs', 'Haskell'],
  ['src/module.lua', 'Lua'],
  ['src/main.f90', 'Fortran Free Form'],
  ['ops/main.tf', 'HCL'],
  ['ops/Dockerfile', 'Dockerfile'],
  ['build/Makefile', 'Makefile'],
  ['build/BUILD', 'Starlark'],
  ['ci/Jenkinsfile', 'Groovy'],
  ['build/Gemfile', 'Ruby'],
  ['CMakeLists.txt', 'CMake'],
  ['templates/index.html', 'HTML'],
  ['templates/index.blade.php', 'Blade'],
  ['api/events.proto', 'Protocol Buffer'],
])('detects %s as a candidate for %s', (path, language) => {
  expect(detectLanguages(path).map((candidate) => candidate.name)).toContain(language);
});

it('uses a first-line interpreter for unfamiliar or extensionless names', () => {
  const env = '@@ -0,0 +1,2 @@\n+#!/usr/bin/env -S python3.12 -u\n+print("ready")';
  const removed = '@@ -1,2 +0,0 @@\n-#!/bin/bash\n-echo ready';
  const later = '@@ -8,0 +8 @@\n+#!/bin/bash';
  expect(detectLanguages('bin/run', env).map((entry) => entry.name)).toContain(
    'Python',
  );
  expect(detectLanguages('bin/run', removed).map((entry) => entry.name)).toContain(
    'Shell',
  );
  expect(detectLanguages('bin/run', later)).toEqual([]);
  expect(detectLanguages('bin/run', '@@ -0,0 +1 @@\n+#!/usr/bin/env')).toEqual([]);
  expect(detectLanguages('bin/run', '@@ -0,0 +1 @@\n+#!')).toEqual([]);
});

it('preserves ambiguous Linguist candidates for a separate purpose decision', () => {
  expect(
    detectLanguages('src/view.ts')
      .map((entry) => entry.type)
      .sort(),
  ).toEqual(['data', 'programming']);
  expect(detectLanguages('README.md').map((entry) => entry.name)).toContain('Markdown');
  expect(detectLanguages('icon.svg')[0]?.type).toBe('data');
});

it.each([
  'server/Caddyfile',
  'server/nginx.conf',
  'data/schema.proto',
  'migrations/001.sql',
  'build/Makefile',
  'ci/Jenkinsfile',
  'ops/Dockerfile',
  'build/Gemfile',
])('treats %s as engineering infrastructure', (filename) => {
  expect(classify('new-infra', [{ filename }])).toEqual(['code']);
});

it('does not assign Code to equally recognized prose or ordinary data', () => {
  expect(
    classify('mixed-data', [
      { filename: 'inputs.json' },
      { filename: 'values.yml' },
      { filename: 'diagram.svg' },
      { filename: 'poetry.lock' },
    ]),
  ).toEqual([]);
  expect(classify('readme', [{ filename: 'README.md' }])).toEqual(['documentation']);
});
