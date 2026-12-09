import { posix } from 'node:path';
import { z } from 'zod';
import { categories, type Category } from '@/contributions/model';
import { detectLanguages } from './languages';
import overrides from './overrides.json' with { type: 'json' };
import type { ChangedFile } from './schema';

const reviewed = z
  .record(
    z.string(),
    z.object({
      categories: z
        .array(z.enum(categories))
        .refine((value) => new Set(value).size === value.length),
      reason: z.string().min(1),
    }),
  )
  .parse(overrides);

const localeDirectory =
  /^(?:i18n(?:\.min)?|l10n|locales?|locali[sz]ation|languages|translations?|po)$/i;
const localeShape = /^[a-z]{2,3}(?:[-_](?:[a-z]{2}|[a-z]{4}|\d{3}))?$/i;
const dedicatedCatalog = /\.(?:po|pot|xlf|xliff|arb|strings|stringsdict)$/i;
const documentation = /\.(?:md|mdx|rst|adoc)$/i;
const testFixture = /(?:^|\/)(?:mdtest|(?:__tests__|tests?|spec)\/fixtures)(?:\/|$)/i;
const engineeringData = new Set([
  'Caddyfile',
  'Nginx',
  'SQL',
  'Protocol Buffer',
  'GraphQL',
]);
const quotedValue = /^['"](?<value>[\w./-]+)['"],?$/;
const languageNames = new Intl.DisplayNames('en', {
  type: 'language',
  fallback: 'none',
});
const registryDeclaration =
  /^(?:export\s+)?(?:const|let)\s+\w*(?:lang|locale|translation|catalog|resource)\w*(?::[^=]+)?\s*=\s*\[[\w'", -]*\];?$/i;
const registryUnion =
  /^(?:export\s+)?type\s+\w*(?:lang|locale)\w*\s*=\s*['"][\w-]+['"](?:\s*\|\s*['"][\w-]+['"])*;?$/i;
const localeTest = /(?:\.test\.|\.spec\.|(?:^|\/)(?:__tests__|tests?)\/)/i;

type Diff = { added: string[]; removed: string[] };

function locale(value: string | undefined) {
  if (!value || !localeShape.test(value)) return undefined;
  const tag = value.replaceAll('_', '-').toLowerCase();
  return languageNames.of(tag.split('-')[0] ?? '') ? tag : undefined;
}

function completeDiff(file: ChangedFile): Diff | undefined {
  if (!file.patch || file.additions === undefined || file.deletions === undefined)
    return undefined;
  const added: string[] = [];
  const removed: string[] = [];
  for (const line of file.patch.split('\n')) {
    if (line.startsWith('+')) added.push(line.slice(1).trim());
    if (line.startsWith('-')) removed.push(line.slice(1).trim());
  }
  if (added.length !== file.additions || removed.length !== file.deletions)
    return undefined;
  return { added, removed };
}

function androidLocale(parts: string[]) {
  const qualifier = parts.find((part) =>
    /^values-[a-z]{2}(?:-r[a-z]{2})?$/i.test(part),
  );
  return locale(qualifier?.slice('values-'.length).replace(/-r/i, '-'));
}

function catalogLocale(parts: string[], suffix: string | undefined) {
  const index = parts.findLastIndex((part) => localeDirectory.test(part));
  return index < 0 ? undefined : (locale(parts[index + 1]) ?? locale(suffix));
}

function documentLocale(parts: string[], stem: string, suffix: string | undefined) {
  if (/^(?:readme|contributing|changelog)[._-]/i.test(stem)) return locale(suffix);
  const directories = parts.slice(0, -1);
  const index = directories.findIndex((part) => /^(?:docs|documentation)$/i.test(part));
  if (index < 0) return undefined;
  const directory = directories[index + 1] ?? '';
  const directoryLocale = /^[a-z]{2}(?:[-_]|$)/i.test(directory)
    ? locale(directory)
    : undefined;
  return directoryLocale ?? locale(suffix === stem ? undefined : suffix);
}

function pathLocale(path: string, doc: boolean) {
  const parts = path.split('/');
  const stem = posix.basename(path, posix.extname(path)).replace(/\.i18n$/i, '');
  const suffix = /(?:^|[._-])([a-z]{2,3}(?:[-_](?:[a-z]{2}|[a-z]{4}|\d{3}))?)$/i.exec(
    stem,
  )?.[1];
  return (
    androidLocale(parts) ??
    catalogLocale(parts, suffix) ??
    (doc ? documentLocale(parts, stem, suffix) : undefined)
  );
}

function substantive(lines: string[]) {
  return lines.filter((line) => line && !/^(?:\/\/|\/\*|\*\s|\*\/)/.test(line));
}

function dictionaryKind(diff: Diff | undefined) {
  if (!diff) return undefined;
  const lines = substantive([...diff.added, ...diff.removed]);
  const entry =
    /^(?:[\w.-]+|"[^"]+"|'[^']+'):\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'),?$/;
  const declaration =
    /^(?:import type \{[\w ,]+\} from ['"][\w./-]+['"];?|(?:export )?(?:const \w+(?:: [\w.,<> ]+)? =|default) \{|export default \w+;?|[{}][;,]?|} as const;?)$/;
  if (!lines.some((line) => entry.test(line))) return undefined;
  return lines.every((line) => entry.test(line) || declaration.test(line))
    ? 'catalog'
    : 'mixed';
}

function isRuffPolicyEdit(basename: string, file: ChangedFile, diff: Diff | undefined) {
  if (!diff || !/^(?:pyproject|\.?ruff)\.toml$/i.test(basename)) return false;
  const section =
    /^(?:@@[^\n]*\blint\.(?:ignore|select)\b|[ +-]\s*\[tool\.ruff\.lint\])/m;
  const lines = substantive([...diff.added, ...diff.removed]);
  const rule = /^['"][A-Z]{1,5}\d{2,4}['"],?\s*(?:#.*)?$/;
  return (
    Boolean(file.patch && section.test(file.patch) && lines.length) &&
    lines.every((line) => rule.test(line))
  );
}

function infrastructureFile(path: string, basename: string) {
  const workflow = /(?:^|\/)\.github\/workflows\/[^/]+\.ya?ml$/i;
  const manifest = /^(?:(?:docker-)?compose(?:\.[\w-]+)?|chart|kustomization)\.ya?ml$/i;
  return workflow.test(path) || manifest.test(basename);
}

function engineeringLanguage(
  candidates: ReturnType<typeof detectLanguages>,
  patch: string | undefined,
) {
  const codeCandidate = ({ type, name }: (typeof candidates)[number]) =>
    type === 'programming' || type === 'markup' || engineeringData.has(name);
  if (!candidates.some(codeCandidate)) return false;
  if (candidates.every(codeCandidate)) return true;
  const source =
    /^[+ -]\s*(?:(?:import|export|package|class|func|fn|def|const|let|type|return|if|for|while)\s+[^<]|[\w.]+\([^\n]*\);\s*$)/m;
  return Boolean(patch && source.test(patch));
}

function translationData(
  path: string,
  scoped: boolean,
  language: string | undefined,
  data: boolean,
) {
  if (dedicatedCatalog.test(path)) return true;
  if (!language) return false;
  if (scoped && /\.mo$/i.test(path)) return true;
  return data && (scoped || /(?:\/values-|\.i18n\.)/i.test(path));
}

function xmlCatalogLocale(path: string, diff: Diff | undefined) {
  if (
    !diff ||
    diff.removed.length ||
    !/(?:^|\/)(?:languages?|locales?|translations?)\.xml$/i.test(path)
  )
    return undefined;
  const [first, ...contents] = diff.added.filter(Boolean);
  const wrapper = /^<(?<tag>language)\s+(?:name|id|code)="(?<language>[\w-]+)">$/.exec(
    first ?? '',
  )?.groups;
  const simpleTag = /^<([a-z]{2,3}(?:-[\w]+)?)>$/i.exec(first ?? '')?.[1];
  const language = locale(wrapper?.language ?? simpleTag);
  const end = contents.at(-1);
  if (!language || end !== `</${wrapper?.tag ?? simpleTag ?? ''}>`) return undefined;
  const items = contents.slice(0, -1);
  const item = /^<item\s+name="[^"]+"\s+value="[^"]*"\s*\/>$/;
  return items.length && items.every((line) => item.test(line)) ? language : undefined;
}

function resource(path: string, file: ChangedFile, diff: Diff | undefined) {
  const scoped = path.split('/').some((part) => localeDirectory.test(part));
  const test = testFixture.test(path);
  const doc = documentation.test(path) && !test;
  const xmlCatalog = xmlCatalogLocale(path, diff);
  const language = xmlCatalog ?? pathLocale(path, doc);
  const candidates = detectLanguages(path, file.patch);
  const executable = engineeringLanguage(candidates, file.patch);
  const data = candidates.length > 0 && candidates.every(({ type }) => type === 'data');
  const dictionary =
    language && scoped && candidates.some(({ type }) => type === 'programming')
      ? dictionaryKind(diff)
      : undefined;
  const localized = Boolean(
    xmlCatalog ||
    dictionary ||
    (doc && language) ||
    translationData(path, scoped, language, data),
  );
  const basename = posix.basename(path);
  const engineering =
    executable ||
    infrastructureFile(path, basename) ||
    isRuffPolicyEdit(basename, file, diff);
  return {
    path,
    doc,
    language,
    localized,
    code: dictionary === 'mixed' || (!doc && !localized && (engineering || test)),
  };
}

function removeUnchanged(
  added: string[],
  removed: string[],
  normalize: (line: string) => string | undefined,
) {
  const remaining = new Map<string, number>();
  for (const line of removed) {
    const key = normalize(line);
    if (key !== undefined) remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  return added.filter((line) => {
    const key = normalize(line);
    if (key === undefined) return true;
    const count = remaining.get(key) ?? 0;
    if (count === 0) return true;
    remaining.set(key, count - 1);
    return false;
  });
}

function registryList(path: string, locales: Set<string>) {
  const inLocaleTest =
    localeTest.test(path) && /(?:i18n|locales?|languages?|translations?)/i.test(path);
  return (line: string) => {
    if (
      !registryDeclaration.test(line) &&
      !registryUnion.test(line) &&
      !(inLocaleTest && /^expect\(\w+\)\.toEqual\(\[[\w'", -]*\]\);?$/.test(line))
    )
      return undefined;
    return line.replace(
      /\s*(?:,|\|)\s*['"]([a-z-]+)['"]/gi,
      (item: string, value: string) => (locales.has(value.toLowerCase()) ? '' : item),
    );
  };
}

function catalogReference(path: string, written: string, assets: Set<string>) {
  if (written.startsWith('@/')) {
    const suffix = '/' + written.slice(2).toLowerCase();
    return (
      [...assets].filter((asset) => asset === suffix.slice(1) || asset.endsWith(suffix))
        .length === 1
    );
  }
  if (!written.startsWith('./') && !written.startsWith('../')) return false;
  const resolved = posix
    .normalize(posix.join(posix.dirname(path), written))
    .toLowerCase();
  return [...assets].some(
    (asset) =>
      asset === resolved || asset.slice(0, -posix.extname(asset).length) === resolved,
  );
}

function catalogImport(line: string, path: string, assets: Set<string>) {
  const match =
    /^import (?:\{\s*)?(?<name>\w+)(?:\s*\})? from ['"](?<path>[@\w./-]+)['"];?$/.exec(
      line,
    )?.groups;
  return match?.path && catalogReference(path, match.path, assets)
    ? match.name
    : undefined;
}

// Combine consecutive lines of a flat registry object. Eligibility still requires its entire literal shape.
function combineEntries(lines: string[]) {
  const result: string[] = [];
  let entry: string[] = [];
  for (const line of lines) {
    if (entry.length || /^(?:['"]?[\w-]+['"]?:\s*)?\{$/.test(line)) {
      entry.push(line);
      if (/^},?$/.test(line)) {
        result.push(entry.join(' '));
        entry = [];
      }
    } else result.push(line);
  }
  return result.concat(entry);
}

function registryObject(line: string, locales: Set<string>, bindings: Set<string>) {
  const match = /^(?:(?<locale>['"]?[\w-]+['"]?):\s*)?\{(?<fields>[^{}]+)\},?$/.exec(
    line,
  )?.groups;
  if (!match?.fields) return false;
  const fields = match.fields
    .trim()
    .replace(/,$/, '')
    .split(/,\s*(?=\w+:)/);
  const entries = fields.map(
    (field) =>
      /^(?<key>\w+):\s*(?<value>'[^']*'|"[^"]*"|\w+)(?:\s+as const)?$/.exec(
        field.trim(),
      )?.groups,
  );
  if (match.locale && locales.has(match.locale.replace(/['"]/g, '').toLowerCase())) {
    return entries.every((field) => {
      if (!field?.key || !field.value) return false;
      if (bindings.has(field.value)) return true;
      return (
        /^(?:name|nativeName|label|flag|dir|priority)$/.test(field.key) &&
        /^(?:'[^']*'|"[^"]*"|\d+)$/.test(field.value)
      );
    });
  }
  return (
    entries.every((field) =>
      Boolean(
        field?.key &&
        /^(?:value|code|locale|id|name|nativeName|label|flag|dir)$/.test(field.key),
      ),
    ) &&
    entries.some((field) =>
      Boolean(
        field?.key &&
        /^(?:value|code|locale|id)$/.test(field.key) &&
        locales.has(field.value?.replace(/['"]/g, '').toLowerCase() ?? ''),
      ),
    )
  );
}

function localeEntry(
  line: string,
  path: string,
  locales: Set<string>,
  assets: Set<string>,
  bindings: Set<string>,
) {
  const target = quotedValue.exec(line)?.groups?.value;
  if (target && assets.has(target.replace(/^\.\//, '').toLowerCase())) return true;
  if (catalogImport(line, path, assets)) return true;
  if (cultureEntry(line, locales)) return true;
  const mapping =
    /^['"]?(?<locale>[\w-]+)['"]?:\s*(?:(?<binding>\w+)|\(\) => import\(['"](?<path>[\w./-]+)['"]\)),?$/.exec(
      line,
    )?.groups;
  if (mapping?.locale && locales.has(mapping.locale.toLowerCase()))
    return Boolean(
      (mapping.binding && bindings.has(mapping.binding)) ||
      (mapping.path && catalogReference(path, mapping.path, assets)),
    );
  return registryObject(line, locales, bindings);
}

function cultureEntry(line: string, locales: Set<string>) {
  const option =
    /^new\s+\{\s*(?:Text|Name|Label)\s*=\s*"[^"]+",\s*(?:Value|Locale|Code)\s*=\s*"([\w-]+)"\s*\},?$/.exec(
      line,
    )?.[1];
  if (option) return locales.has(option.toLowerCase());
  const mapping = /^"([\w-]+)"\s*=>\s*"([\w-]+)",?$/.exec(line);
  const source = locale(mapping?.[1]);
  const target = locale(mapping?.[2]);
  return Boolean(
    source && target && locales.has(target) && source.startsWith(target + '-'),
  );
}

function registryOnly(
  diff: Diff | undefined,
  path: string,
  locales: Set<string>,
  assets: Set<string>,
) {
  if (!diff || assets.size === 0) return false;
  const canonical = registryList(path, locales);
  const added = substantive(diff.added);
  const removed = substantive(diff.removed);
  if (added.length + removed.length === 0) return false;
  const newLines = removeUnchanged(added, removed, canonical);
  const oldLines = removeUnchanged(removed, added, canonical);
  const delta = [...combineEntries(newLines), ...combineEntries(oldLines)];
  if (delta.length === 0) {
    return [...added, ...removed].some((line) => {
      const normalized = canonical(line);
      return normalized !== undefined && normalized !== line;
    });
  }
  const bindings = new Set(
    delta.flatMap((line) => {
      const name = catalogImport(line, path, assets);
      return name ? [name] : [];
    }),
  );
  return delta.every((line) => localeEntry(line, path, locales, assets, bindings));
}

function localeTableOnly(diff: Diff | undefined, locales: Set<string>) {
  const lines = diff && [...diff.added, ...diff.removed].filter(Boolean);
  const table = /^\|\s*\x60([\w-]+)\x60\s*\|\s*[^|]+\|\s*$/;
  const credit =
    /^[-*]\s+(?:\p{Regional_Indicator}{2}\s+)?\*\*[^*]+\*\*:\s*\x60([\w-]+)\x60\s+-\s+Contributed by\s+\*\*\[@[\w-]+\]\(https:\/\/github\.com\/[\w-]+\/?\)\*\*$/u;
  return Boolean(
    lines?.length &&
    lines.every((line) => {
      const language = table.exec(line)?.[1] ?? credit.exec(line)?.[1];
      return Boolean(language && locales.has(language.toLowerCase()));
    }),
  );
}

function contributorRoster(path: string, diff: Diff | undefined) {
  if (!diff || !/(?:^|\/)contributors\.md$/i.test(path)) return false;
  const lines = [...diff.added, ...diff.removed].filter(Boolean);
  const entry = /^[-*]\s+\[@?[\w-]+\]\(https:\/\/github\.com\/[\w-]+\/?\)$/;
  return lines.length > 0 && lines.every((line) => entry.test(line));
}

/** Suppress supporting edits only when primary localization evidence and a complete patch agree. */
export function classifyAutomatically(files: ChangedFile[]): Category[] {
  const records = files.map((file) => {
    const diff = completeDiff(file);
    const paths = file.previous_filename
      ? [file.filename, file.previous_filename]
      : [file.filename];
    return { diff, resources: paths.map((path) => resource(path, file, diff)) };
  });
  const localized = records.flatMap(({ resources }) =>
    resources.filter((item) => item.localized),
  );
  const locales = new Set(
    localized.flatMap((item) => (item.language ? [item.language] : [])),
  );
  const assets = new Set(localized.map((item) => item.path.toLowerCase()));
  const result = new Set<Category>();
  if (localized.length) result.add('localization');
  for (const { diff, resources } of records) {
    for (const { path, doc, localized: translation, code } of resources) {
      if (
        doc &&
        (translation ||
          (!localeTableOnly(diff, locales) && !contributorRoster(path, diff)))
      )
        result.add('documentation');
      if (code && !registryOnly(diff, path, locales, assets)) result.add('code');
    }
  }
  return categories.filter((category) => result.has(category));
}

export function classify(id: string, files: ChangedFile[]): Category[] {
  const override = Object.hasOwn(reviewed, id) ? reviewed[id] : undefined;
  return override?.categories ?? classifyAutomatically(files);
}
