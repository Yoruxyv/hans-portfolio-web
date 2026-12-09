import { readFile, writeFile } from 'node:fs/promises';
import { format } from 'prettier';
import { z } from 'zod';
import { projectCatalogSchema } from '@/projects/definition';

const path = new URL('../src/content/projects.schema.json', import.meta.url);
const output = await format(
  JSON.stringify(z.toJSONSchema(projectCatalogSchema, { io: 'input' })),
  { parser: 'json' },
);
if (process.argv.includes('--check')) {
  if ((await readFile(path, 'utf8')).replace(/\r\n/g, '\n') !== output)
    throw new Error('Project editor schema is stale. Run npm run content:schema.');
} else {
  await writeFile(path, output);
}
