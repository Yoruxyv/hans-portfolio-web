// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import {
  classify,
  classifyAutomatically,
} from '../../../scripts/github/contributions/classify';

function changed(filename: string, added: string[], removed: string[] = []) {
  return {
    filename,
    additions: added.length,
    deletions: removed.length,
    patch: [
      `@@ -1,${removed.length} +1,${added.length} @@`,
      ...removed.map((line) => `-${line}`),
      ...added.map((line) => `+${line}`),
    ].join('\n'),
  };
}

it('classifies OpenCodeReview #2242 automatically from the translated documents and sync-list edit', () => {
  expect(
    classify('no-override', [
      { filename: 'docs/i18n/README.id-ID.md' },
      { filename: 'docs/i18n/CONTRIBUTING.id-ID.md' },
      changed('scripts/github-actions/check-translation-sync.js', [
        '  "docs/i18n/README.id-ID.md",',
      ]),
    ]),
  ).toEqual(['documentation', 'localization']);
});

it('honors the reviewed OpenCodeReview #2112 decision for the UI catalog and locale regressions', () => {
  expect(
    classify('PR_kwDOSgbPIs8AAAABSJkmfQ', [
      changed('pages/src/i18n/id.ts', [
        'export const id = {',
        '  "footer.contact": "Hubungi kami",',
        '};',
      ]),
      { filename: 'pages/src/content/docs/id.ts' },
      { filename: 'pages/src/components/Footer.test.tsx' },
    ]),
  ).toEqual(['localization']);
});

it('counts new catalog imports, locale picker entries, literal loader entries and locale-list tests as localization', () => {
  expect(
    classify('new-locale', [
      { filename: 'src/i18n/locales/fr/common.json' },
      changed('src/i18n/config.ts', [
        "import fr from '@/i18n/locales/fr/common.json';",
        'fr: {',
        '  common: fr,',
        '},',
        "{ code: 'fr', label: 'Français', dir: 'ltr' as const },",
        "fr: () => import('./locales/fr/common.json'),",
      ]),
      changed(
        'src/i18n/languages.test.ts',
        ["expect(codes).toEqual(['en', 'fr']);"],
        ["expect(codes).toEqual(['en']);"],
      ),
    ]),
  ).toEqual(['localization']);
});

it('preserves all categories when a localization PR also changes functional behavior and documentation', () => {
  expect(
    classify('mixed', [
      { filename: 'src/locales/fr.json' },
      { filename: 'docs/api/authentication.md' },
      changed(
        'src/i18n/loader.ts',
        [
          "const supportedLocales = ['en', 'fr'];",
          '  if (!payload.ok) throw new Error("Catalog unavailable");',
        ],
        ["const supportedLocales = ['en'];"],
      ),
      changed('src/i18n/languages.test.ts', ['expect(cache.isExpired()).toBe(true);']),
    ]),
  ).toEqual(['code', 'documentation', 'localization']);
});

it('keeps independent evidence in every order and subset of a mixed contribution', () => {
  const evidence = [
    changed('src/loader.ts', ['export function load() { return fetch(url); }']),
    { filename: 'docs/usage.md' },
    { filename: 'src/locales/fr.json' },
  ] as const;
  const labels = ['code', 'documentation', 'localization'];
  for (let mask = 1; mask < 8; mask++) {
    const included = (_: unknown, index: number) => Boolean(mask & (1 << index));
    const files = evidence.filter(included);
    for (const first of files) {
      const rest = files.filter((file) => file !== first);
      for (const tail of [rest, [...rest].reverse()]) {
        expect(classifyAutomatically([first, ...tail])).toEqual(
          labels.filter(included),
        );
      }
    }
  }
});

it('requires complete dictionary declarations even when the line starts like an export', () => {
  const catalog = [
    'import type { Messages } from "./types";',
    'export const fr: Messages = {',
    '  "home": "Accueil",',
    '} as const;',
  ];
  const categories = (line: string) =>
    classifyAutomatically([changed('web/i18n/fr.ts', [...catalog, line])]);
  expect(categories('export default fr;')).toEqual(['localization']);
  expect(categories('export default fr; start();')).toEqual(['code', 'localization']);
});

it('requires a source keyword or complete call for ambiguous TypeScript patches', () => {
  const categories = (line: string) =>
    classifyAutomatically([changed('src/view.ts', [line])]);
  expect(categories('const label = "Home";')).toEqual(['code']);
  expect(categories('view.render();')).toEqual(['code']);
  expect(categories('view.render(); trailing text')).toEqual([]);
  expect(categories('return <text>')).toEqual([]);
});

it('keeps both categories when a source dictionary also changes a function', () => {
  expect(
    classify('mixed-catalog', [
      changed('web/i18n/fr.ts', [
        'export const fr: Record<string, string> = {',
        '  "nav.home": "Accueil",',
        '};',
        'export function load() { return resolve(); }',
      ]),
    ]),
  ).toEqual(['code', 'localization']);
});

it('recognizes a source dictionary and a locale type union with only a new option', () => {
  expect(
    classify('source-catalog', [
      changed('web/i18n/fr.ts', [
        'const fr: Record<string, string> = {',
        '  "home": "Accueil",',
        '}',
        'export default fr;',
      ]),
      changed(
        'web/i18n/types.ts',
        ["export type Language = 'en' | 'fr';"],
        ["export type Language = 'en';"],
      ),
    ]),
  ).toEqual(['localization']);
});

it('keeps Code when a sync script changes its behavior or the patch is incomplete', () => {
  const doc = { filename: 'docs/fr/install.md' };
  const sync = changed('scripts/sync-docs.js', ["  'docs/fr/install.md',"]);
  expect(classify('behavior', [doc, { ...sync, additions: 2 }])).toEqual([
    'code',
    'documentation',
    'localization',
  ]);
  expect(
    classify('behavior', [
      doc,
      changed(sync.filename, [
        "  'docs/fr/install.md',",
        '  await syncAll({ force: true });',
      ]),
    ]),
  ).toEqual(['code', 'documentation', 'localization']);
  expect(classify('unavailable', [doc, { filename: sync.filename }])).toEqual([
    'code',
    'documentation',
    'localization',
  ]);
});

it('recognizes executable Markdown regression fixtures, regular guides and unknown data', () => {
  expect(
    classifyAutomatically([
      { filename: 'crates/linter/tests/fixtures/regression.md' },
      { filename: 'crates/linter/src/rules/fix.rs' },
    ]),
  ).toEqual(['code']);
  expect(classify('new-guide', [{ filename: 'docs/api/authentication.md' }])).toEqual([
    'documentation',
  ]);
  expect(
    classify('metadata', [
      { filename: '.gitattributes' },
      { filename: 'LICENSE' },
      { filename: 'data.json' },
    ]),
  ).toEqual([]);
});

it('keeps reviewed mixed-purpose judgments authoritative', () => {
  expect(
    classify('PR_kwDOR50T8s8AAAABI-0jdg', [
      { filename: 'README.md' },
      { filename: 'jobstreet.ts' },
    ]),
  ).toEqual(['code']);
});

it('uses Android locale resource paths and keeps independent Kotlin behavior', () => {
  const strings = changed('app/src/main/res/values-ja/strings.xml', [
    '<resources>',
    '  <string name="continue_button">続ける</string>',
    '</resources>',
  ]);
  expect(classifyAutomatically([strings])).toEqual(['localization']);
  expect(
    classifyAutomatically([
      strings,
      changed('app/src/main/RetryQueue.kt', ['  delay(backoff.nextDelay())']),
      changed('app/src/test/RetryQueueTest.kt', [
        '  assertEquals(2, request.attempts)',
      ]),
    ]),
  ).toEqual(['code', 'localization']);
});

it('leaves unfamiliar XML data unclassified and keeps independent C# behavior', () => {
  const options = changed('src/Language.xml', [
    '<fr>',
    '  <item name="country" value="Belgium" />',
    '</fr>',
  ]);
  expect(classifyAutomatically([options])).toEqual([]);
  expect(
    classifyAutomatically([
      options,
      changed('src/RetryPolicy.cs', ['return Backoff.Exponential(attempt);']),
    ]),
  ).toEqual(['code']);
});

it('recognizes compiled gettext only in a locale scope and preserves Modelica or Motoko elsewhere', () => {
  expect(
    classify('compiled-resource', [{ filename: 'locales/fr/LC_MESSAGES/messages.mo' }]),
  ).toEqual(['localization']);
  expect(classify('source', [{ filename: 'src/Main.mo' }])).toEqual(['code']);
});

it('recognizes archive roster entries and preserves new written guidance', () => {
  expect(
    classify('new-profile', [
      changed('docs/CONTRIBUTORS.md', [
        '',
        '- [@new-reviewer](https://github.com/new-reviewer/)',
      ]),
    ]),
  ).toEqual([]);
  expect(
    classify('guidance', [
      changed('CONTRIBUTORS.md', ['New contributors should test on Windows.']),
    ]),
  ).toEqual(['documentation']);
});

it('uses reviewed context for the xDSL lint-policy change in a shared manifest', () => {
  const file = changed('pyproject.toml', [], ['  "RUF003",']);
  const files = [{ ...file, patch: file.patch.replace(' @@', ' @@ lint.ignore = [') }];
  expect(classifyAutomatically(files)).toEqual([]);
  expect(classify('PR_kwDOGC3Yqs8AAAABCL3KDg', files)).toEqual(['code']);
});

it('keeps a locale guide and a similarly keyed shipping option when a catalog is added', () => {
  expect(
    classifyAutomatically([
      changed('locales/fr.yaml', ['checkout: Commander']),
      changed('README.md', [
        '| `fr` | Delivery requires an address in mainland France. |',
      ]),
      changed('src/shipping.js', ["{ code: 'fr', label: 'France' },"]),
    ]),
  ).toEqual(['code', 'documentation', 'localization']);
});

it.each([
  ['Zig cross-compilation', 'build.zig', '    target = b.standardTargetOptions(.{});'],
  [
    'CMake linkage',
    'CMakeLists.txt',
    'target_link_libraries(worker PRIVATE Threads::Threads)',
  ],
  ['Nix shell build inputs', 'flake.nix', '    packages = [ pkgs.openssl ];'],
  ['Bazel test timeout', 'tests/BUILD.bazel', '    timeout = "long",'],
  ['Terraform replica settings', 'ops/compute.tf', '  instance_type = "t3.small"'],
  ['Ruby dependency group', 'build/Gemfile', 'gem "rake", require: false'],
  [
    'Go workflow race checks',
    '.github/workflows/test.yml',
    '      - run: go test -race ./...',
  ],
  [
    'Compose dependency health',
    'ops/compose.override.yaml',
    '      condition: service_healthy',
  ],
  ['Kustomize image pin', 'ops/prod/kustomization.yaml', '    newTag: "2.4.1"'],
])('recognizes an unseen %s change', (_change, filename, setting) => {
  expect(classifyAutomatically([changed(filename, [setting])])).toEqual(['code']);
});

it.each([
  ['Cargo package metadata', 'Cargo.toml', ['description = "Fast text search"']],
  ['Python package settings without context', 'pyproject.toml', ['  "ABC001",']],
  [
    'Helm chart metadata',
    'deploy/chart/Chart.yaml',
    ['description: Text search workers'],
  ],
  ['workflow comment only', '.github/workflows/test.yml', ['  # Run on Linux', '  ']],
  [
    'workflow example',
    'docs/examples/.github/workflows/test.yml',
    ['  run: dotnet test'],
  ],
])('keeps unseen %s unclassified', (_change, filename, lines) => {
  expect(classifyAutomatically([changed(filename, lines)])).toEqual([]);
});

it('requires complete evidence for structured infrastructure edits and preserves YAML nesting', () => {
  const change = changed(
    'ops/kustomization.yaml',
    ['    replicas: 3'],
    ['  replicas: 3'],
  );
  expect(classifyAutomatically([change])).toEqual(['code']);
  expect(classifyAutomatically([{ ...change, additions: 2 }])).toEqual([]);
  expect(classifyAutomatically([{ filename: change.filename }])).toEqual([]);
  const same = changed('ops/compose.yaml', ['  image: redis  '], ['  image: redis']);
  expect(classifyAutomatically([same])).toEqual([]);
});

it('keeps ambiguous source names in All without a category until the patch establishes purpose', () => {
  expect(classify('ambiguous-ts', [{ filename: 'src/screen.ts' }])).toEqual([]);
  expect(
    classify('xml-ts', [changed('screen.ts', ['<TS version="2.1">', '</TS>'])]),
  ).toEqual([]);
  expect(
    classify('typed-source', [
      changed('src/screen.ts', ['export const screen = "home";']),
    ]),
  ).toEqual(['code']);
  const partial = changed('src/screen.ts', ['  mountScreen();']);
  expect(classify('typed-partial', [{ ...partial, additions: 2 }])).toEqual(['code']);
});
