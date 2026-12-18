// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  audioIssues,
  budgetIssues,
  checkFragment,
  encounterIssues,
} from '../../../scripts/performance/performance-contract';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { performanceReport } from '../../../scripts/performance/performance-report';
import {
  performanceAccounting,
  requestIssues,
  type Ownership,
} from '../../../scripts/performance/performance-accounting';

it('accepts local fragment references and rejects active content and external resources', () => {
  function check(content: string) {
    checkFragment(
      '<div data-wind class="wind-field">' + content + '</div>',
      'wind.txt',
      'wind',
    );
  }
  expect(() => {
    check('<use href="#bell" xlink:href="#bell" fill="url(#ink)"/>');
  }).not.toThrow();
  for (const content of [
    '<g onClick="run()"/>',
    '<foreignObject/>',
    '<script></script>',
    '<source srcset="bell.webp"/>',
    '<use href="/bell.svg"/>',
    '<use xlink:href="bell.svg#bell"/>',
    '<path fill="url(bell.svg#ink)"/>',
  ]) {
    expect(() => {
      check(content);
    }).toThrow('Invalid localized fragment wind.txt');
  }
  expect(() => {
    checkFragment('<div data-wind></div>', 'wind.txt', 'wind');
  }).toThrow('Invalid localized fragment wind.txt');
});

function measure(html: string, assets: Record<string, string>) {
  const directory = mkdtempSync(join(tmpdir(), 'portfolio-performance-'));
  try {
    const files = {
      'index.html': html,
      'id/index.html': html,
      'zh/index.html': html,
      ...assets,
    };
    for (const [name, body] of Object.entries(files)) {
      mkdirSync(dirname(join(directory, name)), { recursive: true });
      writeFileSync(join(directory, name), body);
    }
    return performanceReport(directory, '/portfolio/');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

it('follows re-exports, cycles and preloads once per URL, while charging duplicate files separately', () => {
  const html =
    '<link rel="modulepreload" href="/portfolio/chunk.js"><script type="module" src="/portfolio/start.js"></script><link rel="preload" as="style" href="/portfolio/page.css">';
  const common = 'export const common = 42;';
  const start =
    'import "./chunk.js";import "./other.js";setTimeout(()=>import("./later.js"), 100);';
  const chunk = 'export * from "./nested/common.mjs"; import "./start.js";';
  const report = measure(html, {
    'chunk.js': chunk,
    'start.js': start,
    'nested/common.mjs': common,
    'other.js': common,
    'later.js': 'export default 1',
    'page.css': 'body{margin:0}',
    'deep/unreferenced.bin': 'small',
  });
  const sum = [chunk, start, common, common].reduce(
    (n, s) => n + gzipSync(s).length,
    0,
  );
  for (const route of report.routes) {
    expect(route.entry).toEqual([
      route.file,
      'chunk.js',
      'start.js',
      'page.css',
      'nested/common.mjs',
      'other.js',
    ]);
    expect(route.text.gzip).toBe(
      sum + gzipSync('body{margin:0}').length + gzipSync(html).length,
    );
  }
  expect(report.javascript.gzip).toBe(sum + gzipSync('export default 1').length);
  expect(report.duplicatePaths).toContainEqual(['nested/common.mjs', 'other.js']);
  expect(report.modules.find((m) => m.path === 'start.js')?.dynamic).toEqual([
    'later.js',
  ]);
  expect(report.files).toContainEqual(
    expect.objectContaining({ path: 'deep/unreferenced.bin', raw: 5 }),
  );
});

it('inventories responsive alternatives separately from text and checks unselected candidates', () => {
  const html =
    '<link rel="preload" as="image" imagesrcset="/portfolio/a.avif 768w, /portfolio/b.avif 1440w"><link rel="preload" as="font" href="/portfolio/font.woff2">';
  const assets = { 'a.avif': 'small', 'font.woff2': 'type' };
  expect(() => measure(html, assets)).toThrow('Missing preload');
  const report = measure(html, { ...assets, 'b.avif': 'large' });
  expect(report.routes[1]?.preloads).toHaveLength(2);
  expect(report.routes[1]?.text.raw).toEqual(Buffer.byteLength(html));
  expect(report.distributionBytes).toBe(3 * Buffer.byteLength(html) + 14);
});

it('includes inert and hidden markup in the document without executing template scripts', () => {
  const html =
    '<dialog hidden><template><svg><path/></svg><script src="/inert.js"></script></template></dialog>';
  const route = measure(html, {}).routes[0];
  expect(route?.templateElements).toBe(3);
  expect(route?.entry).toEqual(['index.html']);
  expect(route?.text.raw).toBe(Buffer.byteLength(html));
});

const start = '<script type="module" src="/portfolio/start.js"></script>';
const assets = {
  'id/index.html': '<html lang="id">' + start + '</html>',
  'zh/index.html': '<html lang="zh-Hans">' + start + '</html>',
  'start.js': 'export const select=()=>import("./scene.js")',
  'scene.js': 'export const scene=1',
  'en.txt': 'English',
  'id.txt': 'Indonesia',
};
const chunks = [
  {
    file: 'start.js',
    imports: [],
    dynamic: ['scene.js'],
    modules: [{ id: 'shared.ts', bytes: 30 }],
  },
  {
    file: 'scene.js',
    imports: [],
    dynamic: [],
    modules: [{ id: 'scene.ts', bytes: 20 }],
  },
];
const approved = measure(start, assets);
const ownership: Ownership = {
  files: new Map(
    approved.files.map(({ path, sha256 }) => [
      path,
      {
        sha256,
        owner: path === 'start.js' || path.endsWith('.html') ? 'page' : 'scene',
        ...(path === 'en.txt' ? { route: 'index.html' } : {}),
        ...(path === 'id.txt' ? { route: 'id/index.html' } : {}),
      },
    ]),
  ),
  modules: new Map([
    ['shared.ts', 'page'],
    ['scene.ts', 'scene'],
  ]),
  templates: new Map(approved.routes.map((r) => [r.file, r.templateSha256])),
};

it('accounts for the complete package and its per-locale increment separately', () => {
  const { issues, distribution } = performanceAccounting(approved, chunks, ownership);
  expect(issues).toEqual([]);
  const owner = distribution.find((d) => d.owner === 'scene');
  expect(owner?.total.files).toBe(3);
  const script = assets['scene.js'];
  const js = brotliCompressSync(script).length;
  const en = brotliCompressSync(assets['en.txt']).length;
  const id = brotliCompressSync(assets['id.txt']).length;
  expect(owner?.total.data).toBe(en + id);
  expect(owner?.routes).toMatchObject([
    {
      file: 'index.html',
      raw: script.length + assets['en.txt'].length,
      js,
      data: en,
      text: js + en,
    },
    {
      file: 'id/index.html',
      raw: script.length + assets['id.txt'].length,
      js,
      data: id,
      text: js + id,
    },
    { file: 'zh/index.html', files: 1, raw: script.length, js, data: 0, text: js },
  ]);
});

it('charges binary textures to their scene and rejects references across owners', () => {
  const texture = '_astro/moonkeeper.abcdefgh.webp';
  const report = measure(start, {
    ...assets,
    'scene.js': "export const texture='/portfolio/" + texture + "'",
    [texture]: 'image',
  });
  const files = new Map(ownership.files);
  for (const file of report.files)
    if (file.path === texture || file.path === 'scene.js')
      files.set(file.path, { owner: 'scene', sha256: file.sha256 });
  const review = { ...ownership, files };
  const { issues, distribution } = performanceAccounting(report, chunks, review);
  expect(issues).toEqual([]);
  const charge = distribution.find((d) => d.owner === 'scene')?.routes[0];
  expect(charge?.binary).toBe(5);
  expect(charge?.brotli).toBe((charge?.text ?? 0) + 5);
  const asset = files.get(texture);
  if (!asset) throw new Error('Missing texture');
  files.set(texture, { ...asset, owner: 'visitor' });
  expect(performanceAccounting(report, chunks, review).issues).toContain(
    'Media owner mismatch: scene.js → ' + texture,
  );
});

it('charges byte-identical documents at different URLs', () => {
  const repeated = measure(start, { 'start.js': 'export {}' });
  expect(repeated.duplicatePaths).toContainEqual([
    'id/index.html',
    'index.html',
    'zh/index.html',
  ]);
});

it('reports hoisted resources, hidden payloads, duplicate membership and undeclared files independently', () => {
  const hidden = '<template><svg><g hidden></g></svg></template>';
  const prefetch = '<link rel="prefetch" as="fetch" href="/portfolio/en.txt">';
  const hoisted = '<link rel="modulepreload" href="/portfolio/scene.js">';
  const changed = measure(start + hidden + prefetch + hoisted, {
    ...assets,
    'nested/extra.bin': 'unaccounted',
    'copy.txt': assets['en.txt'],
  });
  const duplicate = structuredClone(chunks);
  duplicate[1]?.modules.push({ id: 'shared.ts?duplicate', bytes: 20 });
  const { issues } = performanceAccounting(changed, duplicate, ownership);
  expect(issues).toEqual(
    expect.arrayContaining([
      'Changed template content: index.html',
      'Changed file: index.html',
      'Automatic dependency: scene.js',
      'Automatic dependency: en.txt',
      'Duplicate module: shared.ts',
      'Module owner mismatch: shared.ts',
      'Unassigned file: nested/extra.bin',
      'Duplicate response: copy.txt, en.txt',
    ]),
  );
  expect(performanceAccounting(approved, [], ownership).issues).toContain(
    'Chunk inventory mismatch',
  );
});

it('reports each missing file and source without consuming the reviewed inventory', () => {
  const incomplete = structuredClone(approved);
  incomplete.files = incomplete.files.filter((file) => file.path !== 'id.txt');
  const partial = structuredClone(chunks);
  partial[1]?.modules.splice(0);
  expect(performanceAccounting(incomplete, partial, ownership).issues).toEqual([
    'Missing file: id.txt',
    'Missing module: scene.ts',
  ]);
  expect(performanceAccounting(approved, chunks, ownership).issues).toEqual([]);
});

it('rejects unsolicited, wrong-locale and stale requests even after a long idle or a previous selection', () => {
  const request = { kind: 'request', path: 'scene.js', generation: 1 } as const;
  const select = { kind: 'select', owner: 'scene', generation: 1 } as const;
  const close = { kind: 'close', generation: 1 } as const;
  expect(requestIssues(ownership, 'index.html', [select, request, close])).toEqual([]);
  expect(
    requestIssues(ownership, 'index.html', [
      request,
      select,
      { ...request, path: 'id.txt' },
      close,
      request,
      { ...select, generation: 2 },
      request,
    ]),
  ).toEqual([
    'Unselected resource: scene.js',
    'Unassigned request: id.txt',
    'Unselected resource: scene.js',
    'Unselected resource: scene.js',
  ]);
});

it.each(
  ['scene', 'other'].flatMap((owner) => [0, 1, 2].map((closed) => ({ owner, closed }))),
)(
  'checks resource ownership after selecting $owner and closing generation $closed',
  ({ owner, closed }) => {
    const select = { kind: 'select', owner: 'scene', generation: 1 } as const;

    const next = { ...select, owner, generation: 2 };

    const prefix =
      closed === 0
        ? [select, next]
        : [select, next, { kind: 'close' as const, generation: closed }];
    for (const route of ['index.html', 'id/index.html']) {
      for (const generation of [1, 2, 3]) {
        for (const path of ['scene.js', 'id.txt', 'start.js']) {
          const active = owner === 'scene' && closed !== 2 && generation === 2;
          const allowed =
            path === 'start.js' ||
            (active && (path === 'scene.js' || route === 'id/index.html'));
          const issues = requestIssues(ownership, route, [
            ...prefix,
            { kind: 'request', path, generation },
          ]);
          expect(
            issues.length,
            JSON.stringify({ prefix, route, path, generation }),
          ).toBe(allowed ? 0 : 1);
        }
      }
    }
  },
);

it('ignores stale closes and rejects reused generations even after closing', () => {
  const first = { kind: 'select', owner: 'scene', generation: 1 } as const;
  const close = { kind: 'close', generation: 1 } as const;
  const second = { ...first, generation: 2 };
  const request = { kind: 'request', path: 'scene.js', generation: 2 } as const;
  expect(
    requestIssues(ownership, 'index.html', [first, second, close, request]),
  ).toEqual([]);
  expect(requestIssues(ownership, 'index.html', [first, close, first])).toEqual([
    'Invalid selection generation',
  ]);
});

it.each([
  [
    '<script type="module" src="/elsewhere.js"></script>',
    {},
    'Unsupported release reference',
  ],
  [
    '<script src="/portfolio/app.js"></script>',
    { 'app.js': 'import(location.hash)' },
    'computed dependency',
  ],
  [
    '<script src="/portfolio/app.js"></script>',
    { 'app.js': 'import("./absent.js")' },
    'Missing dependency',
  ],
  ['<script>import("./late.js")</script>', {}, 'inline script'],
  [
    '<link rel="stylesheet" href="/portfolio/a.css">',
    { 'a.css': '@import "b.css";' },
    'flattened release CSS',
  ],
  ['<link rel="stylesheet" href="/portfolio/a.css">', {}, 'Missing entry dependency'],
] as const)('refuses incomplete accounting for %s', (html, files, reason) => {
  expect(() => measure(html, files)).toThrow(reason);
});

it('charges a shared dependency only once to startup even when a leaf imports it', () => {
  const shared = 'export const paint=1';
  const split = measure(start, {
    ...assets,
    'start.js': 'import "./shared.js"; export const open=()=>import("./scene.js")',
    'shared.js': shared,
    'scene.js': 'export {paint} from "./shared.js"',
  });
  const entry = split.routes[0];
  expect(entry?.entry).toEqual(['index.html', 'start.js', 'shared.js']);
  expect(split.modules.find((m) => m.path === 'scene.js')?.eager).toEqual([
    'shared.js',
  ]);
  expect(entry?.javascript.raw).toBe(
    split.javascript.raw - Buffer.byteLength('export {paint} from "./shared.js"'),
  );
});

it('accepts every exact limit and flags every one-byte overrun independently', () => {
  const { distribution } = performanceAccounting(approved, chunks, ownership);
  const owner = distribution.find((item) => item.owner === 'scene');
  if (!owner) throw new Error('Missing scene');
  for (const extra of [0, 1]) {
    const routes = structuredClone(approved.routes);
    const scene = structuredClone(owner);
    const route = routes[1];
    const activation = scene.routes[1];
    if (!route || !activation) throw new Error('Missing second locale');
    route.text.brotli = 57344 + extra;
    route.html.brotli = 28672 + extra;
    route.javascript.brotli = 12288 + extra;
    route.javascript.raw = 34816 + extra;
    route.stylesheets.brotli = 16384 + extra;
    route.stylesheets.raw = 81920 + extra;
    Object.assign(activation, {
      js: 5120 + extra,
      decodedJs: 16384 + extra,
      css: 3072 + extra,
      data: 8192 + extra,
      text: 16384 + extra,
      brotli: 81920 + extra,
    });
    scene.total.text = 32768 + extra;
    expect(budgetIssues(routes, scene)).toHaveLength(extra ? 13 : 0);
  }
});

it('retains delayed imports in the graph even beyond a browser observation window', () => {
  const delayed = measure(start, {
    ...assets,
    'start.js': 'setTimeout(()=>import("./scene.js"),900000)',
  });
  const missingEdge = chunks.map((c) => ({ ...c, dynamic: [] }));
  expect(performanceAccounting(delayed, missingEdge, ownership).issues).toContain(
    'Chunk edges differ: start.js',
  );
});

it('charges shared code on every cold path and rejects sibling or stale traffic', () => {
  const files = new Map(ownership.files);
  const script = files.get('scene.js');
  const localized = files.get('id.txt');
  if (!script || !localized) throw new Error('Missing fixture');
  files.set('scene.js', {
    ...script,
    owner: 'experience',
    consumers: ['visitor', 'scene', 'moonkeeper'],
  });
  files.set('id.txt', { sha256: localized.sha256, owner: 'visitor' });
  const modules = new Map(ownership.modules);
  modules.set('scene.ts', 'experience');
  const review = { ...ownership, files, modules };
  const { issues, distribution } = performanceAccounting(approved, chunks, review);
  expect(issues).toEqual([]);
  for (const owner of ['visitor', 'scene', 'moonkeeper']) {
    const cost = distribution.find((row) => row.owner === owner)?.routes[0];
    expect(cost?.decodedJs).toBe(assets['scene.js'].length);
  }
  expect(
    requestIssues(review, 'index.html', [
      { kind: 'request', path: 'scene.js' },
      { kind: 'select', owner: 'visitor', generation: 1 },
      { kind: 'request', path: 'scene.js', generation: 1 },
      { kind: 'request', path: 'en.txt', generation: 1 },
      { kind: 'select', owner: 'scene', generation: 2 },
      { kind: 'close', generation: 1 },
      { kind: 'request', path: 'scene.js', generation: 1 },
      { kind: 'request', path: 'id.txt', generation: 2 },
      { kind: 'request', path: 'en.txt', generation: 2 },
    ]),
  ).toEqual([
    'Unselected resource: scene.js',
    'Unselected resource: en.txt',
    'Unselected resource: scene.js',
    'Unselected resource: id.txt',
  ]);
});

it('isolates the Wind texture allowance and keeps the existing activation text limits', () => {
  const { distribution } = performanceAccounting(approved, chunks, ownership);
  const scene = distribution.find((item) => item.owner === 'scene');
  const activation = scene?.routes[0];
  if (!scene || !activation) throw new Error('Missing scene');
  const wind = { ...scene, owner: 'wind' };
  wind.total.binary = 262144;
  activation.brotli = 278528;
  expect(budgetIssues([], wind)).toEqual([]);
  expect(budgetIssues([], scene)).toHaveLength(1);
  wind.total.binary++;
  activation.brotli++;
  activation.text = 16385;
  expect(budgetIssues([], wind)).toHaveLength(3);
});

it('caps separately activated field recordings and their decoder', () => {
  const limits = { binary: 860160, js: 3584, decodedJs: 8192 };
  const files = [163840, 116000, 116000, 116000, 116000, 116000, 116320];
  expect(audioIssues(limits, files)).toEqual([]);
  for (const key of ['binary', 'js', 'decodedJs'] as const)
    expect(audioIssues({ ...limits, [key]: limits[key] + 1 }, files)).toHaveLength(1);
  expect(audioIssues(limits, files.slice(1))).toHaveLength(1);
  expect(audioIssues(limits, [163841, ...files.slice(1)])).toHaveLength(1);
});

it('allows only Train its measured scripts and recording lengths', () => {
  const { distribution } = performanceAccounting(approved, chunks, ownership);
  const scene = distribution.find((row) => row.owner === 'scene');
  const activation = scene?.routes[0];
  if (!scene || !activation) throw Error('Missing scene');
  const train = { ...scene, owner: 'train' };
  Object.assign(activation, { js: 11264, decodedJs: 26624, text: 16384 });
  expect(budgetIssues([], train)).toEqual([]);
  expect(budgetIssues([], scene)).toHaveLength(2);
  activation.js++;
  activation.decodedJs++;
  activation.text++;
  expect(budgetIssues([], train)).toHaveLength(3);
  const audio = { binary: 761856, js: 3584, decodedJs: 8192 };
  const files = [163840, 110000, 110000, 110000, 100080];
  expect(audioIssues(audio, files, 167936)).toEqual([]);
  expect(audioIssues(audio, files, 167937)).toHaveLength(1);
  expect(audioIssues(audio, files.slice(1), 167936)).toHaveLength(1);
  expect(audioIssues(audio, [163841, ...files.slice(1)], 167936)).toHaveLength(1);
  for (const key of ['binary', 'js', 'decodedJs'] as const)
    expect(
      audioIssues({ ...audio, [key]: audio[key] + 1 }, files, 167936),
    ).toHaveLength(1);
});

it('charges lower-sky encounters to one bounded deferred script', () => {
  const limit = { files: 1, js: 20480, decodedJs: 49152 };
  expect(encounterIssues(limit)).toEqual([]);
  for (const change of [
    { files: 2 },
    { js: 0 },
    { js: 20481 },
    { decodedJs: 49153 },
    { decodedJs: NaN },
  ]) {
    expect(encounterIssues({ ...limit, ...change })).toHaveLength(1);
  }
});
