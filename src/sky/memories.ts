// Stable v1 slots. 0 = absent, 1 = unread, 2 = read.
// Slots 14 and 15 are the accepted pet count and a four-bit journey mask.
// 0 Star, 1 Koi, 2 Bell, 3 Cat, 4 Train, 5 Nebula, 6 Swallow, 7 Answer,
// 8–13 travellers in their original order. Do not reorder these slots.
type Page = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;
const key = 'hans-valerie:atlas:v1';
let fallback: string | undefined;

export function progress() {
  try {
    const data = fallback ?? localStorage.getItem(key);
    if (data && /^[012]{14}[0-3][\da-f]$/.test(data)) return data;
  } catch {
    fallback = '';
  }
  return '0000000000000000';
}

export function refresh() {
  document
    .querySelector('.belfry')
    ?.toggleAttribute('data-unread', progress().slice(0, 14).includes('1'));
}

export function write(data?: string) {
  try {
    if (!data) {
      localStorage.removeItem(key);
      fallback = undefined;
    } else if (fallback === undefined) localStorage.setItem(key, data);
    else fallback = data;
  } catch {
    fallback = data ?? '';
  }
  refresh();
}
export const temporary = () => fallback !== undefined;

export function remember(page: Page, value = 1) {
  const before = progress();
  if (page < 14 && before[page] !== '0') return;
  const digit = value.toString(16);
  if (before[page] !== digit)
    write(before.slice(0, page) + digit + before.slice(page + 1));
}
