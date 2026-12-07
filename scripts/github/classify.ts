import type { Category } from '@/contributions/model';
import overrides from './overrides.json' with { type: 'json' };
import { z } from 'zod';
import { categories } from '@/contributions/model';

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

const localizationPath =
  /(?:^|\/)(?:i18n|l10n|locales?|translations?|po)(?:\/|$)|\.(?:po|pot|xlf|xliff|arb)$/i;
const translatedDocument =
  /(?:^|\/)(?:readme|contributing|changelog)[._-][a-z]{2}(?:[-_][a-z]{2,4})?\.md$/i;
const documentationPath =
  /(?:^|\/)(?:docs|documentation)(?:\/|$)|\.(?:md|mdx|rst|adoc)$/i;
const codePath =
  /\.(?:py|[cm]?[jt]sx?|rs|go|java|kt|swift|dart|vue|svelte|astro|c|cpp|cs|rb|php|sh|css|scss|html|sql)$/i;

/** A matching path can establish multiple categories. Unknown or config-only changes stay unclassified. */
export function classify(id: string, paths: string[]): Category[] {
  const override = Object.hasOwn(reviewed, id) ? reviewed[id] : undefined;
  if (override) return override.categories;
  const result = new Set<Category>();
  for (const path of paths) {
    const localization = localizationPath.test(path) || translatedDocument.test(path);
    const documentation = documentationPath.test(path);
    if (localization) result.add('localization');
    if (documentation) result.add('documentation');
    if (!documentation && !localization && codePath.test(path)) result.add('code');
  }
  return categories.filter((category) => result.has(category));
}
