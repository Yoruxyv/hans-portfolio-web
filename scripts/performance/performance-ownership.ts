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
export const musicTracks = ['river', 'windows', 'blue'];
export const recordings = new Map([
  ['wind-audio', ['grove', 'rain', 'summer', 'festival', 'dry']],
  ['train-audio', ['rail', 'pane', 'tide', 'surf']],
  ['environment', ['bird', 'bugs']],
]);
export const markers = new Map([
  ['atlas', 'class="folio"'],
  ['train', 'class="train-field"'],
  ['wind', 'class="wind-field"'],
  ['nursery', 'data-passages'],
  ['visitor', 'id="mv-kitten"'],
  ['moonkeeper', 'class="moonkeeper-field"'],
]);
export const experiences = [...markers.keys()];
export const modules = new Map<string, string>([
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
export const templates = {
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

export const publicFiles = [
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

export const pageAssets = [
  /^_astro\/Portfolio\.[\w-]{8}\.css$/,
  /^_astro\/Portfolio\.astro_astro_type_script_index_0_lang\.[\w-]{8}\.js$/,
  /^_astro\/manrope-variable\.[\w-]{8}\.woff2$/,
  /^_astro\/noto-sans-sc-portfolio\.[\w-]{8}\.woff2$/,
  /^_astro\/noto-sans-sc-details\.[\w-]{8}\.woff2$/,
  /^_astro\/night-currents\.[\w-]{8}\.webp$/,
];

export const sharedOwners = new Map([
  ['experience', experiences],
  ['sound', ['wind', 'train']],
  ['environment', ['wind-audio', 'train-audio']],
]);
