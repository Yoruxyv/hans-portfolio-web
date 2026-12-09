import { expect, it } from 'vitest';
import { classify } from '../../scripts/github/classify';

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
      changed('README.md', ['| `fr` | French |']),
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
    classify('ruff-like', [
      { filename: 'crates/linter/resources/mdtest/regression.md' },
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

it.each([
  ['<language name="fr">', '</language>'],
  ['<fr>', '</fr>'],
])(
  'recognizes an XML catalog block %s and static culture registration automatically',
  (opening, closing) => {
    expect(
      classify('new-culture', [
        changed('src/Language.xml', [
          opening,
          '<item name="welcome" value="Bienvenue" />',
          closing,
        ]),
        changed('src/Settings.cs', [
          'new { Text = "Français", Value = "fr" },',
          '"fr-FR" => "fr",',
        ]),
      ]),
    ).toEqual(['localization']);
  },
);

it('recognizes compiled gettext only in a locale scope and preserves Modelica or Motoko elsewhere', () => {
  expect(
    classify('compiled-resource', [{ filename: 'locales/fr/LC_MESSAGES/messages.mo' }]),
  ).toEqual(['localization']);
  expect(classify('source', [{ filename: 'src/Main.mo' }])).toEqual(['code']);
});

it('recognizes archive roster entries and locale credits without suppressing guidance', () => {
  expect(
    classify('new-profile', [
      changed('CONTRIBUTORS.md', ['', '- [@hans](https://github.com/hans)']),
    ]),
  ).toEqual([]);
  expect(
    classify('guidance', [
      changed('CONTRIBUTORS.md', ['New contributors should test on Windows.']),
    ]),
  ).toEqual(['documentation']);
  expect(
    classify('new-locale', [
      { filename: 'locales/fr.yaml' },
      changed('README.md', [
        '- 🇫🇷 **French**: `fr` - Contributed by **[@hans](https://github.com/hans)**',
      ]),
    ]),
  ).toEqual(['localization']);
});

it('treats Ruff policy changes as engineering while leaving general project metadata unclassified', () => {
  const file = changed('pyproject.toml', [], ['  "RUF003", # example rule']);
  expect(
    classify('lint-rule', [
      { ...file, patch: file.patch.replace(' @@', ' @@ lint.ignore = [') },
    ]),
  ).toEqual(['code']);
  expect(
    classify('metadata', [changed('pyproject.toml', ['description = "An example"'])]),
  ).toEqual([]);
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
