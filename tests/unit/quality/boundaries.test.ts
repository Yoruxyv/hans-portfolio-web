import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { boundaryViolations } from '../../../scripts/architecture/check-boundaries';

async function fixture(files: Record<string, string>) {
  const root = await mkdtemp(join(tmpdir(), 'portfolio-boundaries-'));
  try {
    await writeFile(
      join(root, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          moduleResolution: 'Bundler',
          baseUrl: '.',
          paths: { '@/*': ['src/*'] },
        },
        include: ['src', 'scripts'],
      }),
    );
    for (const [name, content] of Object.entries(files)) {
      const file = join(root, name);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, content);
    }
    return await boundaryViolations(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

it('distinguishes build-only frontmatter, JSON script data and type-only client imports', async () => {
  const errors = await fixture({
    'src/pages/index.astro': `---
import { readFile } from 'node:fs/promises';
---
<script type="application/json">"import('node:fs')"</script>
<script>
  import type { RecordShape } from '../content/domain';
  import '../browser/page';
</script>`,
    'src/content/domain.ts': 'export interface RecordShape { id: string }',
    'src/browser/page.ts': 'export const title = document.title;',
  });
  expect(errors).toEqual([]);
});

it('rejects direct Node dependencies in Astro client script blocks and script sources', async () => {
  const errors = await fixture({
    'src/pages/index.astro': `<script>import 'node:fs';</script><script src="../content/build.ts"></script>`,
    'src/content/build.ts': "export { readFile } from 'node:fs/promises';",
  });
  expect(errors).toEqual([
    'Build-time dependency in browser: src/pages/index.astro → src/content/build.ts (src/pages/index.astro:1)',
    'Unapproved browser dependency: src/pages/index.astro → node:fs (src/pages/index.astro:1)',
  ]);
});

it('rejects transitive client violations through shared reexports and catches literal dynamic imports', async () => {
  const errors = await fixture({
    'src/pages/index.astro': "<script>import('../shared/bridge');</script>",
    'src/shared/bridge.ts': "export { value } from './leaf';",
    'src/shared/leaf.ts':
      "import { readFile } from 'node:fs/promises'; export const value = readFile;",
  });
  expect(errors).toEqual([
    'Unapproved browser dependency: src/pages/index.astro → src/shared/bridge.ts → src/shared/leaf.ts → node:fs/promises (src/shared/leaf.ts:1)',
  ]);
});

it('rejects circular Astro dependencies and indirect acquisition imports of content', async () => {
  const errors = await fixture({
    'src/components/One.astro': "---\nimport Two from './Two.astro';\n---\n<Two />",
    'src/components/Two.astro': "---\nimport One from './One.astro';\n---\n<One />",
    'scripts/github/client.ts': "import '../../src/shared/bridge';",
    'src/shared/bridge.ts': "import '../content/editorial';",
    'src/content/editorial.ts': 'export const name = "Hans";',
  });
  expect(errors).toEqual([
    'Circular authored imports: src/components/One.astro → src/components/Two.astro → src/components/One.astro',
    'UI or content dependency in GitHub acquisition: scripts/github/client.ts → src/shared/bridge.ts → src/content/editorial.ts (src/shared/bridge.ts:1)',
  ]);
});

it('rejects imports that cannot be resolved statically', async () => {
  const errors = await fixture({
    'src/pages/index.astro': '<script src={target}></script>',
    'src/browser/page.ts': 'export const load = (target: string) => import(target);',
  });
  expect(errors).toEqual([
    'Non-literal module reference: src/browser/page.ts:1',
    'Non-literal module reference: src/pages/index.astro:1',
  ]);
});

it('rejects an Astro module in a browser-owned folder and browser execution from frontmatter', async () => {
  const errors = await fixture({
    'src/pages/index.astro':
      "---\nimport '../shared/bridge';\n---\n<script>import '../browser/Card.astro';</script>",
    'src/shared/bridge.ts': "export { title } from '../browser/title';",
    'src/browser/title.ts': 'export const title = document.title;',
    'src/browser/Card.astro': '<p>A server component</p>',
  });
  expect(errors).toEqual([
    'Browser dependency in Astro frontmatter: src/pages/index.astro → src/shared/bridge.ts → src/browser/title.ts (src/shared/bridge.ts:1)',
    'Build-time dependency in browser: src/pages/index.astro → src/browser/Card.astro (src/pages/index.astro:4)',
  ]);
});

it('enforces the browser phase of a feature-owned controller', async () => {
  const errors = await fixture({
    'src/pages/index.astro': "---\nimport '../profile/contact.browser';\n---",
    'src/profile/contact.browser.ts': "import 'node:fs';",
  });
  expect(errors).toEqual([
    'Browser dependency in Astro frontmatter: src/pages/index.astro → src/profile/contact.browser.ts (src/pages/index.astro:2)',
    'Unapproved browser dependency: src/profile/contact.browser.ts → node:fs (src/profile/contact.browser.ts:1)',
  ]);
});

it('rejects side-effect imports and reexports even if all named bindings are types', async () => {
  const errors = await fixture({
    'src/pages/index.astro': `<p>é</p>
<script>
  import type { Stats } from 'node:fs';
  export type { Socket } from 'node:net';
  import { type FileHandle } from 'node:fs/promises';
  export { type Socket } from 'node:net';
  import fs, { type Dirent } from 'node:fs';
</script>`,
  });
  expect(errors).toEqual([
    'Unapproved browser dependency: src/pages/index.astro → node:fs (src/pages/index.astro:7)',
    'Unapproved browser dependency: src/pages/index.astro → node:fs/promises (src/pages/index.astro:5)',
    'Unapproved browser dependency: src/pages/index.astro → node:net (src/pages/index.astro:6)',
  ]);
});

it('allows the portable identity contract but rejects runtime dependencies from it', async () => {
  const errors = await fixture({
    'src/contributions/model.ts':
      "export { githubAccount } from '../profile/identity';",
    'src/profile/identity.ts':
      "import 'node:fs'; export const githubAccount = 'author';",
    'scripts/github/client.ts': "import '../../src/profile/content';",
    'src/profile/content.ts': "export const name = 'Curated name';",
  });
  expect(errors).toEqual([
    'Non-portable contract dependency: src/profile/identity.ts → node:fs',
    'UI or content dependency in GitHub acquisition: scripts/github/client.ts → src/profile/content.ts (scripts/github/client.ts:1)',
  ]);
});

it('allows sync entrypoints to load snapshots while acquisition modules stay isolated', async () => {
  const errors = await fixture({
    'scripts/github/activity/sync.ts': "import '../../../src/profile/load';",
    'scripts/github/activity/observe.ts': "import '../../../src/profile/load';",
    'src/profile/load.ts': 'export const snapshot = {};',
  });
  expect(errors).toEqual([
    'UI or content dependency in GitHub acquisition: scripts/github/activity/observe.ts → src/profile/load.ts (scripts/github/activity/observe.ts:1)',
  ]);
});
