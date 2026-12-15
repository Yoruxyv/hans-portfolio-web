import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { releaseBase } from '@/seo/site';
import { siteBase } from '../build/site-base';
import {
  graphPath,
  performanceAccounting,
  type Ownership,
} from './performance-accounting';
import { performanceReport } from './performance-report';

const manifest = z.object({
  files: z.array(z.tuple([z.string(), z.hash('sha256')])),
  graph: z.array(
    z.object({
      file: z.string(),
      imports: z.array(z.string()),
      dynamic: z.array(z.string()),
      modules: z.array(z.object({ id: z.string(), bytes: z.number().nonnegative() })),
    }),
  ),
});

const pageModules = [
  '\0vite/preload-helper.js',
  'src/browser/dialogs.ts',
  'src/browser/navigation.ts',
  'src/browser/start.ts',
  'src/contributions/archive.browser.ts',
  'src/evidence/studio.browser.ts',
  'src/profile/contact.browser.ts',
  'src/projects/screenshot.browser.ts',
  'src/shared/by-id.ts',
  'src/shared/listen.ts',
  'src/shared/sequence.ts',
  'src/shared/observe-size.ts',
  'src/shared/painting-depth.ts',
  'src/shared/media.ts',
  'src/sky/celestial-shape.ts',
  'src/sky/cues.ts',
  'src/sky/discovery.ts',
  'src/sky/memories.ts',
  'src/sky/night.ts',
  'src/sky/experience-loader.ts',
  'src/sky/painting.ts',
  'src/sky/preference.ts',
  'src/sky/starlight.ts',
  'src/sky/village.ts',
  'src/sky/verified.ts',
];
const nurseryModules = ['nursery-formation', 'nursery-light', 'nursery', 'passage'].map(
  (name) => 'src/sky/' + name + '.ts',
);
const musicTracks = ['river', 'windows', 'blue'];
const recordings = new Map([
  ['wind-audio', ['grove', 'rain', 'summer', 'festival', 'dry']],
  ['train-audio', ['rail', 'pane', 'tide', 'surf']],
  ['environment', ['bird', 'bugs']],
]);
const markers = new Map([
  ['atlas', 'class="folio"'],
  ['train', 'class="train-field"'],
  ['wind', 'class="wind-field"'],
  ['nursery', 'data-passages'],
  ['visitor', 'id="mv-kitten"'],
  ['moonkeeper', 'class="moonkeeper-field"'],
]);
const experiences = [...markers.keys()];
const modules = new Map<string, string>([
  ...[
    'encounters',
    'night-brush',
    'night-comet',
    'night-controls',
    'night-field',
    'night-input',
    'night-jelly',
    'night-kite',
    'night-letter',
    'night-links',
    'night-openings',
    'night-planet',
    'night-ray',
    'night-routes',
    'night-swallow',
    'night-travel',
    'night-visitors',
  ].map((name) => ['src/sky/' + name + '.ts', 'encounters'] as const),
  ['src/sky/atlas.ts', 'atlas'],
  ['src/sky/binding.ts', 'atlas'],
  ['src/sky/sound.ts', 'sound'],
  ...['soundscape', 'timbre', 'paper', 'voices'].map(
    (name) => ['src/sky/' + name + '.ts', 'soundscape'] as const,
  ),
  ['src/shared/kitten.wav', 'soundscape'],
  ['src/sky/music.ts', 'music'],
  ...musicTracks.map((name) => ['src/shared/music/' + name + '.ogg', 'music'] as const),
  ['src/sky/environment.ts', 'environment'],
  ...[
    'train',
    'train-paint',
    'train-art',
    'train-carriage',
    'train-stroke',
    'train-motion',
    'train-coast',
  ].map((name) => ['src/sky/' + name + '.ts', 'train'] as const),
  ...['train-audio', 'train-recordings'].map(
    (name) => ['src/sky/' + name + '.ts', 'train-audio'] as const,
  ),
  ...['wind', 'wind-art'].map((name) => ['src/sky/' + name + '.ts', 'wind'] as const),
  ...['wind-audio', 'wind-recordings'].map(
    (name) => ['src/sky/' + name + '.ts', 'wind-audio'] as const,
  ),
  ...[...recordings].flatMap(([owner, names]) =>
    names.map(
      (name) =>
        [
          'src/shared/' +
            (owner === 'train-audio' ? 'train' : 'wind') +
            '/' +
            name +
            '.mp3',
          owner,
        ] as const,
    ),
  ),
  ['src/sky/experience.ts', 'experience'],
  ...['moonkeeper', 'moonkeeper-motion', 'moonkeeper-art'].map(
    (name) => ['src/sky/' + name + '.ts', 'moonkeeper'] as const,
  ),
  ...['visitor', 'visitor-art', 'visitor-motion'].map(
    (name) => ['src/sky/' + name + '.ts', 'visitor'] as const,
  ),
  ...pageModules.map((id) => [id, 'page'] as const),
  ...nurseryModules.map((id) => [id, 'nursery'] as const),
]);

// Only authored evidence and the ordinary meteor may use inert templates.
// Review serialized content for each locale before updating these locks.
const templates = {
  authored: {
    'index.html': 'e388c974368e92a8c573ac6659cf44d5c99aa172d7b842b96c1921879661b32a',
    'id/index.html': '28d9dc5294e2ac5d6fd885e9a9b43587c342891e25bdfdd80e958dccdd5f9d8e',
    'zh/index.html': '1366375ad4b1d12c442d9288e8af5ab1439318214ffd5a07a30341a072be45d8',
  },
  fixture: {
    'index.html': '3fffc4a5358ea7b434114a8f8e642e987d8496d8cb36dc7296e6a18727cc7f97',
    'id/index.html': '6c967d9544a9c935fc9fa81cebcb4541b3b36770a7cecfd5a0d337858760273d',
    'zh/index.html': '0f6242ddffc29e141cee02bfdd76c42fb08b511045f361d266194b3bacc9b253',
  },
};

const publicFiles = [
  'apple-touch-icon.png',
  'favicon-32.png',
  'favicon.svg',
  'robots.txt',
  'sitemap.xml',
  'social-card.jpg',
  'social-card-id.jpg',
  'social-card-zh.jpg',
  ...[
    'hans-github-avatar.png',
    'manrope-OFL.txt',
    'noto-sans-sc-OFL.txt',
    'painting-depth.png',
    'painting-shader.glsl',
    'pangankita.webp',
    'semantix.png',
    'starry-night.jpg',
    'tachyron.png',
    ...[768, 1080, 1440, 1879].map((w) => `starry-night-${w}.avif`),
  ].map((file) => 'media/' + file),
];

const pageAssets = [
  /^_astro\/Portfolio\.[\w-]{8}\.css$/,
  /^_astro\/Portfolio\.astro_astro_type_script_index_0_lang\.[\w-]{8}\.js$/,
  /^_astro\/manrope-variable\.[\w-]{8}\.woff2$/,
  /^_astro\/noto-sans-sc-portfolio\.[\w-]{8}\.woff2$/,
  /^_astro\/noto-sans-sc-details\.[\w-]{8}\.woff2$/,
  /^_astro\/night-currents\.[\w-]{8}\.webp$/,
];

type Report = ReturnType<typeof performanceReport>;
type Route = Report['routes'][number];
type Distribution = ReturnType<typeof performanceAccounting>['distribution'][number];

export const windTextureLimit = 256 * 1024;

export function budgetIssues(routes: Route[], owner: Distribution) {
  const issues: string[] = [];
  const check = (label: string, value: number, limit: number) => {
    if (!Number.isSafeInteger(value) || value < 0 || value > limit)
      issues.push(`${label} ${value} / ${limit} bytes`);
  };
  for (const r of routes) {
    check(r.file + ' initial text', r.text.brotli, 55296);
    check(r.file + ' HTML', r.html.brotli, 26624);
    check(r.file + ' JS', r.javascript.brotli, 12288);
    check(r.file + ' CSS', r.stylesheets.brotli, 16384);
    check(r.file + ' decoded JS', r.javascript.raw, 34816);
    check(r.file + ' decoded CSS', r.stylesheets.raw, 81920);
  }
  const wind = owner.owner === 'wind',
    train = owner.owner === 'train';
  if (wind) check('Wind texture', owner.total.binary, windTextureLimit);
  for (const r of owner.routes) {
    check(r.file + ' activation JS', r.js, train ? 11 * 1024 : 5120);
    check(r.file + ' decoded activation JS', r.decodedJs, train ? 26 * 1024 : 16384);
    check(r.file + ' activation CSS', r.css, 3072);
    check(r.file + ' localized data', r.data, 8192);
    check(r.file + ' activation text', r.text, 16384);
    check(r.file + ' activation total', r.brotli, wind ? 272 * 1024 : 81920);
  }
  check(owner.owner + ' distribution text', owner.total.text, 32768);
  return issues;
}

// One deferred procedural renderer. No fragment, font, audio or texture requests.
export function encounterIssues(
  cost: Pick<Distribution['total'], 'files' | 'js' | 'decodedJs'>,
) {
  if (
    cost.files !== 1 ||
    !Number.isSafeInteger(cost.js) ||
    !Number.isSafeInteger(cost.decodedJs) ||
    cost.js <= 0 ||
    cost.js > 20 * 1024 ||
    cost.decodedJs <= 0 ||
    cost.decodedJs > 48 * 1024
  )
    return ['Lower sky must fit one deferred module (20 KiB Brotli, 48 KiB decoded)'];
  return [];
}
export function audioIssues(
  total: Pick<Distribution['total'], 'binary' | 'js' | 'decodedJs'>,
  lengths: number[],
  tide?: number,
) {
  const train = tide !== undefined;
  const valid = (n: number, max: number) =>
    Number.isSafeInteger(n) && n > 0 && n <= max;
  if (
    lengths.length !== (train ? 5 : 7) ||
    (train && !valid(tide, 164 * 1024)) ||
    lengths.some((n) => !valid(n, 160 * 1024)) ||
    !valid(total.binary, (train ? 744 : 840) * 1024) ||
    !valid(total.js, 3584) ||
    !valid(total.decodedJs, 8192)
  )
    return ['Deferred ' + (train ? 'Train' : 'Wind') + ' audio exceeds budget'];
  return [];
}
function one(paths: string[], rule: RegExp) {
  const matches = paths.filter((path) => rule.test(path));
  if (matches.length !== 1 || !matches[0])
    throw new Error('Expected one asset matching ' + String(rule));
  return matches[0];
}

function validateRoute(route: Route) {
  if (route.shells.length !== experiences.length)
    throw new Error('Unexpected scene count for ' + route.file);
  const font =
    route.file === 'zh/index.html' ? 'noto-sans-sc-portfolio' : 'manrope-variable';
  if (
    route.entry.length !== 3 ||
    !route.javascript.raw ||
    !route.stylesheets.raw ||
    route.preloads.length !== 2 ||
    route.preloads.some((p) => p.rel.join(' ') !== 'preload') ||
    route.hintedPaths.length !== 5 ||
    !route.hintedPaths.some((path) => path.startsWith('_astro/' + font + '.')) ||
    route.hintedPaths.filter((path) => path.startsWith('media/starry-night-'))
      .length !== 4
  )
    throw new Error('Unexpected entry or preload for ' + route.file);
}

function checkImports(report: Report, scripts: Set<string>, files: Ownership['files']) {
  const delayed = new Set([
    'train:train-audio',
    'wind:wind-audio',
    'sound:environment',
    'soundscape:music',
  ]);
  const isEntry = (path: string) => report.routes.every((r) => r.entry.includes(path));
  for (const module of report.modules) {
    for (const to of module.dynamic) {
      const from = files.get(module.path)?.owner ?? '',
        target = files.get(to)?.owner ?? '';
      const valid = isEntry(module.path)
        ? scripts.delete(to)
        : delayed.delete(from + ':' + target);
      if (!valid) throw new Error('Unexpected dynamic import ' + to);
    }
    if (module.eager.some((path) => !isEntry(path)))
      throw new Error('Unexpected static dependency ' + module.path);
  }
  if (scripts.size || delayed.size) throw new Error('Missing activation module');
}
const sharedOwners = new Map([
  ['experience', experiences],
  ['sound', ['wind', 'train']],
  ['environment', ['wind-audio', 'train-audio']],
]);

function assignAudio(paths: string[], assign: (path: string, owner: string) => void) {
  assign(one(paths, /^_astro\/sound\.[\w-]{8}\.js$/), 'sound');
  assign(one(paths, /^_astro\/music\.[\w-]{8}\.js$/), 'music');
  for (const name of musicTracks)
    assign(one(paths, new RegExp('^_astro/' + name + '\\.[\\w-]{8}\\.ogg$')), 'music');
  for (const [owner, names] of recordings) {
    assign(one(paths, new RegExp('^_astro/' + owner + '\\.[\\w-]{8}\\.js$')), owner);
    for (const name of names)
      assign(one(paths, new RegExp('^_astro/' + name + '\\.[\\w-]{8}\\.mp3$')), owner);
  }
}

function validateResources(
  shell: Route['shells'][number],
  name: string,
  texture: string | undefined,
  digests: Map<string, string>,
  base: string,
) {
  const control = name === 'train' || name === 'wind';
  if (
    shell['data-sound'] !== (control ? 'true' : undefined) ||
    shell['data-texture'] !== (texture && base + texture) ||
    shell['data-digest'] !==
      (texture &&
        'sha256-' + Buffer.from(digests.get(texture) ?? '', 'hex').toString('base64'))
  )
    throw new Error('Invalid activation resources for ' + name);
}

function ownership(
  report: Report,
  digests: Map<string, string>,
  base: string,
  fixture: boolean,
): Ownership {
  const paths = [...digests.keys()];
  const files = new Map<
    string,
    { owner: string; sha256: string; route?: string; consumers?: readonly string[] }
  >();
  const assign = (path: string, owner = 'page', route?: string) => {
    const sha256 = digests.get(path);
    if (!sha256 || files.has(path))
      throw new Error('Missing or repeated asset assignment ' + path);
    const consumers = sharedOwners.get(owner);
    files.set(path, {
      owner,
      sha256,
      ...(consumers ? { consumers } : {}),
      ...(route ? { route } : {}),
    });
  };
  for (const path of publicFiles) assign(path);
  assign(fixture ? 'media/repoditor.png' : 'media/repoditor.webp');
  for (const pattern of pageAssets) assign(one(paths, pattern));
  const avatar = /^profile\/[a-f0-9]{64}\.webp$/;
  if (paths.some((path) => avatar.test(path))) assign(one(paths, avatar));

  for (const route of report.routes) {
    assign(route.file, 'page', route.file);
    validateRoute(route);
  }
  const textures = new Map([
    ['moonkeeper', one(paths, /^_astro\/moonkeeper\.[\w-]{8}\.webp$/)],
    ['wind', one(paths, /^_astro\/wind\.[\w-]{8}\.webp$/)],
  ]);
  textures.forEach((path, name) => {
    assign(path, name);
  });
  const common = one(paths, /^_astro\/experience\.[\w-]{8}\.js$/);
  assign(common, 'experience');
  const encounters = one(paths, /^_astro\/encounters\.[\w-]{8}\.js$/);
  assign(encounters, 'encounters');
  const soundscape = one(paths, /^_astro\/soundscape\.[\w-]{8}\.js$/);
  assign(soundscape, 'soundscape');
  assign(one(paths, /^_astro\/kitten\.[\w-]{8}\.wav$/), 'soundscape');
  const scripts = new Set([
    soundscape,
    common,
    encounters,
    one(paths, /^_astro\/sound\.[\w-]{8}\.js$/),
  ]);
  for (const name of experiences) {
    const stylesheet = one(
      paths,
      new RegExp('^_astro/' + name + '\\.[\\w-]{8}\\.css$'),
    );
    const script = one(paths, new RegExp('^_astro/' + name + '\\.[\\w-]{8}\\.js$'));
    assign(stylesheet, name);
    assign(script, name);
    scripts.add(script);
    for (const route of report.routes) {
      const shell = route.shells.find((entry) => entry.id === name + '-dialog');
      const scene = paths.find((path) => base + path === shell?.['data-scene']);
      if (!scene || !shell) throw new Error('Missing ' + name + ' for ' + route.file);
      validateResources(shell, name, textures.get(name), digests, base);
      const hash = Buffer.from(digests.get(scene) ?? '', 'hex');
      if (
        shell['data-stylesheet'] !== base + stylesheet ||
        shell['data-integrity'] !== 'sha256-' + hash.toString('base64') ||
        scene !==
          '_astro/' + name + '.' + hash.toString('base64url').slice(0, 8) + '.txt'
      )
        throw new Error('Invalid ' + name + ' fingerprint for ' + route.file);
      assign(scene, name, route.file);
    }
  }
  assignAudio(paths, assign);
  checkImports(report, scripts, files);
  return {
    files,
    modules,
    templates: new Map(
      Object.entries(fixture ? templates.fixture : templates.authored),
    ),
  };
}

function checkCss(
  body: string,
  base: string,
  path: string,
  review: Ownership,
  owner: string,
) {
  for (const match of body.matchAll(/url\(\s*['"]?([^'")\s]+)/gi)) {
    const url = match[1] ?? '';
    if (
      !url.startsWith(base) ||
      review.files.get(url.slice(base.length))?.owner !== owner
    )
      throw new Error('Unexpected CSS dependency in ' + path);
  }
}

function checkFragment(body: string, path: string, owner: string) {
  const marker = markers.get(owner);
  if (
    marker &&
    path.endsWith('.txt') &&
    (!body.includes('data-' + owner) ||
      !body.includes(marker) ||
      /\son\w+=|<(?:script|iframe|object|img|image|style|link|embed|foreignObject)\b|\s(?:src|srcset)=|\s(?:xlink:)?href\s*=\s*(?!["']#)|url\(\s*(?!#)/i.test(
        body,
      ))
  )
    throw new Error('Invalid localized fragment ' + path);
}

function checkTexture(
  report: Report,
  review: Ownership,
  path: string,
  body: string,
  owner: string,
) {
  const media = report.modules.find((m) => m.path === path)?.media ?? [];
  if (
    new Set(media).size !== media.length ||
    media.length !==
      (owner === 'music'
        ? musicTracks.length
        : owner === 'soundscape'
          ? 1
          : (recordings.get(owner)?.length ?? 0))
  )
    throw new Error('Missing ' + owner + ' media');
  for (const url of media) {
    const asset = review.files.get(url);
    if (
      asset?.owner !== owner ||
      !body.includes('sha256-' + Buffer.from(asset.sha256, 'hex').toString('base64'))
    )
      throw new Error('Invalid ' + owner + ' media integrity');
  }
}

function checkSceneOwnership(body: string, path: string, owner: string) {
  if (
    owner !== 'atlas' &&
    /data-atlas[ =>]|fa-(?:book|cover|orbit|leaf|icon)/.test(body)
  )
    throw new Error('Atlas content leaked into ' + path);
  if (
    owner !== 'train' &&
    /data-train[ =>]|train-(?:card|field|motion|story|ticket)/.test(body)
  )
    throw new Error('Train content leaked into ' + path);
  if (owner !== 'wind' && /data-wind[ =>]|wind-(?:card|field|motion|story)/.test(body))
    throw new Error('Wind content leaked into ' + path);
  if (
    owner !== 'moonkeeper' &&
    /data-moonkeeper|moonkeeper-(?:field|caption|motion)|data-(?:shore|rays|loops)=/.test(
      body,
    )
  )
    throw new Error('Moonkeeper content leaked into ' + path);
  if (
    owner !== 'visitor' &&
    /data-visitor|visitor-(?:field|room|motion)|mv-(?:kitten|moth)/.test(body)
  )
    throw new Error('Visitor content leaked into ' + path);
  if (
    owner !== 'nursery' &&
    /data-nursery(?:[=>\s]|$)|nursery-(?:scene|guide|field|depth|shape|release)|id="(?:ascent|thread|creation)-(?!meteor)|painted-creation|@keyframes drift/.test(
      body,
    )
  )
    throw new Error('Nursery content leaked into ' + path);
}

function checkSources(
  directory: string,
  report: Report,
  review: Ownership,
  base: string,
) {
  for (const { path } of report.files) {
    const asset = review.files.get(path);
    if (!asset || !/\.(?:css|js|html|txt)$/.test(path)) continue;
    const body = readFileSync(join(directory, path), 'utf8');
    checkSceneOwnership(body, path, asset.owner);
    if (path.endsWith('.js')) checkTexture(report, review, path, body, asset.owner);
    if (path.endsWith('.css')) checkCss(body, base, path, review, asset.owner);
    checkFragment(body, path, asset.owner);
  }
}

export function checkPerformance(
  directory = 'dist',
  prefix = releaseBase(),
  fixture = process.env.PORTFOLIO_VISUAL_CONTENT === '1',
) {
  const base = siteBase(prefix);
  const built = manifest.parse(JSON.parse(readFileSync(graphPath(directory), 'utf8')));
  const report = performanceReport(directory, base);
  const review = ownership(report, new Map(built.files), base, fixture);
  const { issues, distribution } = performanceAccounting(report, built.graph, review);
  function audioCost(owner: string) {
    const audio = distribution.find((item) => item.owner === owner);
    if (!audio) throw new Error('Missing ' + owner);
    const files = report.files.filter(
      (f) =>
        f.path.endsWith('.mp3') &&
        [owner, 'environment'].includes(review.files.get(f.path)?.owner ?? ''),
    );
    const tide = files.find((f) => f.path.startsWith('_astro/tide.'));
    issues.push(
      ...audioIssues(
        audio.total,
        files.filter((f) => f !== tide).map((f) => f.raw),
        tide?.raw,
      ),
    );
    return audio.total;
  }
  const audio = audioCost('wind-audio'),
    trainAudio = audioCost('train-audio');
  const sky = distribution.find((item) => item.owner === 'encounters');
  const effects = distribution.find((item) => item.owner === 'soundscape')?.total;
  const music = distribution.find((item) => item.owner === 'music')?.total;
  if (
    !music ||
    music.files !== 4 ||
    music.js > 2048 ||
    music.decodedJs > 5120 ||
    music.binary > 6656 * 1024 ||
    report.files.some((file) => file.path.endsWith('.ogg') && file.raw > 2350 * 1024)
  )
    issues.push('Deferred music exceeds budget');
  if (
    !effects ||
    effects.files !== 2 ||
    effects.js > 3584 ||
    effects.decodedJs > 8192 ||
    effects.binary > 160 * 1024
  )
    issues.push('Deferred soundscape exceeds budget');
  if (!sky) throw new Error('Missing lower-sky encounters');
  issues.push(...encounterIssues(sky.total));
  const activations = experiences.map((name) => {
    const owner = distribution.find((item) => item.owner === name);
    if (!owner) throw new Error('Missing ' + name + ' distribution');
    issues.push(...budgetIssues(report.routes, owner));
    return owner;
  });
  if (issues.length) throw new Error(issues.join('\n'));
  checkSources(directory, report, review, base);
  return {
    report,
    activations,
    review,
    audio,
    trainAudio,
    effects,
    music,
    encounters: sky.total,
  };
}
