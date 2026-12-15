// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { clamp, lang, type Night, type Point } from './night-field';
import type { Opening } from './night-openings';
function byId(id: string) {
  return document.getElementById(id);
}
export const labels = (
  {
    en: [
      'Launch a shooting star into the open sky',
      'Return the golden feather to the wind',
      'Wake the blue star',
      'Answer the golden star',
      'A swallow has left a golden feather.',
      'Two swallows fly together into the stars.',
      'A second star has turned gold.',
      'The light returns to its first star.',
    ],
    id: [
      'Kirim bintang jatuh ke langit',
      'Kembalikan bulu emas ke angin',
      'Bangunkan bintang biru',
      'Balas cahaya bintang emas',
      'Burung layang-layang meninggalkan sehelai bulu emas.',
      'Dua burung layang-layang terbang bersama di antara bintang.',
      'Bintang kedua berubah keemasan.',
      'Cahaya kembali ke bintang pertama.',
    ],
    'zh-Hans': [
      '向夜空送出一颗流星',
      '把金色羽毛还给风',
      '唤醒蓝星',
      '回应金色星星',
      '燕子留下一根金色的羽毛。',
      '两只燕子一起飞向星空。',
      '另一颗星星变成了金色。',
      '星光回到了第一颗星星。',
    ],
  } as const
)[lang];
export const words = (
  {
    en: [
      'Turn the wandering planet’s rings',
      'Three gold orbits. Release the planet',
      'Unfold a letter to the stars',
      'I saved you a star. Fold and send the letter',
      'Catch the golden comet',
      'A sunflower opened. Return it to the sky',
      'Touch the sky ray’s wings',
      'A constellation rose from its back. Release it',
      'Call the next visitor with Alt Shift V. Use the arrow keys to change visitors, Enter to interact or Escape to dismiss.',
      'Waiting for open sky.',
      'Hold in open sky or press Alt Shift V for a visitor.',
    ],
    id: [
      'Putar cincin planet pengembara',
      'Tiga orbit emas. Lepaskan planet',
      'Buka surat untuk bintang',
      'Kusimpan bintang untukmu. Lipat dan kirim surat',
      'Tangkap komet emas',
      'Bunga matahari mekar. Kembalikan ke langit',
      'Sentuh sayap pari langit',
      'Rasi bintang muncul dari punggungnya. Lepaskan pari',
      'Alt Shift V memanggil pengunjung. Gunakan tombol panah untuk beralih, Enter untuk berinteraksi, atau Escape untuk menutup.',
      'Menunggu ruang di langit.',
      'Tekan lama di langit atau tekan Alt Shift V untuk memanggil pengunjung.',
    ],
    'zh-Hans': [
      '转动流浪行星的星环',
      '三条金色轨道。送行星远行',
      '展开写给星星的信',
      '为你留了一颗星。折好并寄出这封信',
      '接住金色彗星',
      '向日葵盛开了。让它重返夜空',
      '轻触飞天蝠鲼的双翼',
      '星座从它背上升起。送它远行',
      '按 Alt Shift V 召唤下一位访客，方向键切换，回车键互动，退出键关闭。',
      '等待天空出现空隙。',
      '长按夜空或按 Alt Shift V 召唤访客。',
    ],
  } as const
)[lang];
export const extra = (
  {
    en: [
      'Tug the kite string',
      'The wind has drawn a spiral. Release the kite',
      'Light the lantern jelly',
      'A pearl is glowing inside the jelly. Let it drift away',
    ],
    id: [
      'Tarik benang layang-layang',
      'Angin melukis pusaran. Lepaskan layang-layang',
      'Nyalakan ubur-ubur lentera',
      'Mutiara bersinar di dalam ubur-ubur. Biarkan ia hanyut',
    ],
    'zh-Hans': [
      '牵动风筝线',
      '风画出了漩涡。放飞风筝',
      '点亮灯笼水母',
      '一颗珍珠在水母里闪烁。让它飘远',
    ],
  } as const
)[lang];
export const starNames = (
  {
    en: [
      'Invite a celestial visitor',
      'Invite the next celestial visitor',
      'Recall the last celestial visitor',
    ],
    id: [
      'Panggil tamu langit',
      'Panggil tamu langit berikutnya',
      'Panggil kembali tamu langit terakhir',
    ],
    'zh-Hans': ['召唤星空访客', '召唤下一位星空访客', '召回上一位星空访客'],
  } as const
)[lang];

/** Attach accessible encounter controls to the host layer for its lifetime. */
export function makeControls({ layer, signal }: Night) {
  const aux = <K extends 'button' | 'div'>(tag: K) => {
    const n = document.createElement(tag);
    n.className = 'sr-only';
    n.style.cssText =
      'position:fixed;top:0;left:0;pointer-events:none;padding:0;border:0';
    return n;
  };
  const air = aux('button'),
    blue = aux('button'),
    status = aux('div');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  air.setAttribute('aria-keyshortcuts', 'Alt+Shift+S');
  air.type = blue.type = 'button';
  air.hidden = blue.hidden = true;
  layer.append(air, blue, status);
  layer.removeAttribute('aria-hidden');

  signal.addEventListener(
    'abort',
    () => {
      for (const node of [air, blue, status]) node.remove();
      layer.setAttribute('aria-hidden', 'true');
    },
    { once: true },
  );

  return { air, blue, status };
}
/** Create the focusable sky target and tie its removal to the supplied signal. */
export function makeCue(signal: AbortSignal) {
  let cuePos = '';
  const cue = document.createElement('button');
  cue.type = 'button';
  cue.hidden = true;
  cue.className = 'sky-whisper';
  cue.setAttribute('aria-description', words[8]);
  const hosts = ['projects', 'contributions', 'about'].map((id) => byId(id));
  hosts.push(document.querySelector('.closing-note'));
  const anchors = [
    document.querySelector('#projects .section-heading'),
    document.querySelector('#contributions .contribution-intro'),
    document.querySelector('#about .profile-location'),
  ];
  function nameCue(title: string) {
    if (cue.getAttribute('aria-label') !== title) cue.setAttribute('aria-label', title);
  }
  function showCue(box: Opening, center: Point, title: string, star = false) {
    if (box.h < 44 || box.w < 148) {
      cue.hidden = true;
      return;
    }
    // Firefox puts its fragment caret on the first piece of actual content.
    // Put the native control after that text and before the first portfolio
    // action. Avoid nesting inside the photo reveal during a normal scroll.
    const after =
      box.owner === 2 && location.hash !== '#about' ? null : anchors[box.owner];
    const owner = after?.parentNode ?? hosts[box.owner];
    if (cue.parentNode !== owner && document.activeElement !== cue) {
      if (after) after.after(cue);
      else owner?.prepend(cue);
    }
    const x = clamp(center.x - 22, box.x, box.x + box.w - 44);
    const y = clamp(center.y - 22, box.y, box.y + box.h - 44);
    const transform =
      'translate3d(' +
      String(Math.round(x)) +
      'px,' +
      String(Math.round(y)) +
      'px,0px)';
    if (cuePos !== transform) {
      cue.style.transform = transform;
      cuePos = transform;
    }
    if (cue.hasAttribute('data-star') !== star) {
      cue.toggleAttribute('data-star', star);
    }
    nameCue(title);
    if (cue.hidden) cue.hidden = false;
  }

  signal.addEventListener(
    'abort',
    () => {
      cue.remove();
    },
    { once: true },
  );
  return { cue, nameCue, showCue };
}
