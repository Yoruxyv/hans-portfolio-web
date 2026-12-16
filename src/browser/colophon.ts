// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { Locale } from '@/i18n/locales';
import css from './colophon.css?inline';

// Keep only the shell labels in the page catalog. These notes travel with
// their typography in one document-scoped import, even on a cold visit.
type Notes = [string, string][];
const notes = {
  en: [
    [
      'The painting',
      'I gave the public-domain reproduction of Vincent van Gogh’s *The Starry Night* (1889) a depth map. As you move, the cypress shifts farther than the hills.',
    ],
    [
      'The music',
      'Yorushika (ヨルシカ) and n-buna inspired the seasons and memories in *What the Wind Kept* and *The Sea Between Stops*. Each has a listening link. I used AI to help create three original ambient pieces. The rain and rail recordings have separate credits.',
    ],
    [
      'The craft',
      'I drew the coast in code to fit your screen. Each scene loads only when opened, by touch, mouse or keyboard. You can reduce motion throughout.',
    ],
    [
      'Type & tools',
      'Manrope, Georgia and Noto Sans SC. I used Astro and TypeScript, WebGL for the painting and Canvas 2D for the coast.',
    ],
  ],
  id: [
    [
      'Lukisan',
      'Saya menambahkan peta kedalaman pada reproduksi domain publik *Malam Berbintang* (1889) karya Vincent van Gogh. Saat Anda bergerak, pohon sipres bergeser lebih jauh daripada bukit.',
    ],
    [
      'Musik',
      'Lagu Yorushika (ヨルシカ) dan n-buna mengilhami kisah musim dan kenangan dalam *Yang Disimpan Angin* dan *Laut di Antara Dua Stasiun*. Keduanya punya tautan ke lagu aslinya. Saya membuat tiga komposisi ambien orisinal dengan bantuan AI. Kredit rekaman hujan dan kereta dicantumkan terpisah.',
    ],
    [
      'Pengerjaan',
      'Saya menggambar pesisir dengan kode agar sesuai dengan layar Anda. Tiap adegan baru dimuat saat dibuka lewat sentuhan, tetikus, atau papan ketik. Gerakan bisa dikurangi.',
    ],
    [
      'Huruf & alat',
      'Manrope, Georgia, dan Noto Sans SC. Saya memakai Astro dan TypeScript, WebGL untuk lukisan, serta Canvas 2D untuk pesisir.',
    ],
  ],
  'zh-Hans': [
    [
      '画作',
      '我给文森特·梵高的《*星月夜*》（1889 年）公版复制图加了一张深度图。你移动时，近处的柏树会比远山多移动一点。',
    ],
    [
      '音乐',
      'Yorushika（ヨルシカ）和 n-buna 在歌里写季节，也写回忆。受他们启发，我做了《*风留下的事*》和《*两站之间的海*》，并在两处都留下了原曲的试听链接。本站的三首原创氛围音乐借助 AI 创作。雨声和列车声来自另行署名的环境录音。',
    ],
    [
      '制作',
      '我用代码画出海岸，让它随着屏幕的形状舒展开来。每个场景都单独加载。你可以用触屏或键盘打开窗户，也可以在减少动态效果的模式下探索。',
    ],
    [
      '字体与工具',
      '字体选用了 Manrope、Georgia 和 Noto Sans SC。我用 Astro 和 TypeScript 搭建网站，用 WebGL 呈现画作，用 Canvas 2D 绘制海岸。',
    ],
  ],
} satisfies Record<Locale, Notes>;

const captions = {
  en: ['A few notes on how this night came to life.', 'Engineering'],
  id: ['Sedikit cerita tentang bagaimana malam ini tercipta.', 'Dokumentasi teknis'],
  'zh-Hans': ['聊聊我是怎样让这片夜空动起来的。', '技术文档'],
} satisfies Record<Locale, [string, string]>;

/** Fill the static shell once. Late imports never open a dialog or move focus. */
function compose() {
  const dialog = document.getElementById('colophon');
  const header = dialog?.querySelector('header');
  const trigger = document.getElementById('credits');
  if (!dialog || !header || !trigger) throw new Error('Missing colophon shell');
  const lang = document.documentElement.lang;
  const locale = lang === 'id' || lang === 'zh-Hans' ? lang : 'en';
  const entries = notes[locale];
  const [subtitle, engineering] = captions[locale];
  const body = document.createElement('div');
  body.className = 'studio-body';
  const title = document.createElement('h2');
  title.textContent = trigger.textContent;
  const intro = document.createElement('p');
  intro.className = 'intro';
  intro.textContent = subtitle;
  const article = writeNotes(entries);
  const links = readingLinks(engineering);
  const style = document.createElement('style');
  style.textContent = css;
  body.append(title, intro, article, links);
  document.head.append(style);
  const heading = header.querySelector('span');
  if (heading) heading.textContent = 'A Living Starry Night';
  dialog.append(body);
}

/**
 * Keep the authored titles in italics without interpreting HTML.
 * @param entries - Heading and paragraph pairs in reading order.
 */
function writeNotes(entries: Notes) {
  const article = document.createElement('article');
  for (const [title, body] of entries) {
    const heading = document.createElement('h3');
    heading.textContent = title;
    const paragraph = document.createElement('p');
    body.split('*').forEach((text, index) => {
      if (index % 2) {
        const emphasis = document.createElement('em');
        emphasis.textContent = text;
        paragraph.append(emphasis);
      } else paragraph.append(text);
    });
    article.append(heading, paragraph);
  }
  return article;
}

/**
 * Use the same revision as the permanent source and license links.
 * @param engineering - Localized title for the architecture guide.
 */
function readingLinks(engineering: string) {
  const links = document.createElement('div');
  links.className = 'desk-links';
  const source = document.querySelector<HTMLAnchorElement>('.github-link');
  const license = document.querySelector<HTMLAnchorElement>('.footer-legal a');
  if (!source || !license) throw new Error('Missing portfolio references');
  for (const [text, href] of [
    ['README', source.href + '#readme'],
    [engineering, new URL('architecture/overview.md', license.href).href],
    ['Yorushika', 'https://yorushika.com/'],
  ] as const) {
    const link = document.createElement('a');
    link.textContent = text;
    link.href = href;
    links.append(link);
  }
  return links;
}

compose();
