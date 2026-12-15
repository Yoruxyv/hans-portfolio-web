// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile, writeFile } from 'node:fs/promises';
import { format } from 'prettier';
import { z } from 'zod';
import { contributionStoriesSchema } from '@/contributions/stories';
import { profileContentSchema } from '@/profile/editorial';
import { projectCatalogSchema } from '@/projects/definition';

for (const [name, schema] of Object.entries({
  projects: projectCatalogSchema,
  profile: profileContentSchema,
  stories: contributionStoriesSchema,
})) {
  const path = new URL(`../../src/content/${name}.schema.json`, import.meta.url);
  const output = await format(JSON.stringify(z.toJSONSchema(schema, { io: 'input' })), {
    parser: 'json',
    printWidth: 88,
  });
  if (process.argv.includes('--check')) {
    if ((await readFile(path, 'utf8')).replace(/\r\n/g, '\n') !== output)
      throw new Error(`${name}.schema.json is stale. Run npm run content:schema.`);
  } else {
    await writeFile(path, output);
  }
}
