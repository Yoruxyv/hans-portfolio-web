import { afterEach, expect, it, vi } from 'vitest';
import { progress, remember, temporary, write } from '@/sky/memories';

const key = 'hans-valerie:atlas:v1';

function store(initial = '') {
  const data = new Map([[key, initial]]);
  const setItem = vi.fn((name: string, value: string) => {
    data.set(name, value);
  });
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => data.get(name),
    setItem,
    removeItem: (name: string) => data.delete(name),
  });
  vi.stubGlobal('document', { querySelector: () => null });
  return { data, setItem };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('ignores malformed state and keeps unread and read discoveries idempotent', () => {
  const { data, setItem } = store('111111111111119z');
  expect(progress()).toBe('0000000000000000');
  remember(0);
  remember(0);
  expect(setItem).toHaveBeenCalledExactlyOnceWith(key, '1000000000000000');
  write('2000000000000000');
  remember(0);
  expect(setItem).toHaveBeenCalledTimes(2);
  expect(data.get(key)).toBe('2000000000000000');
});

it('merges the latest stored progress and resets only this version', () => {
  const { data } = store();
  data.set('unrelated', 'value');
  remember(14, 2);
  data.set(key, '020000000000002a');
  remember(15, 11);
  expect(progress()).toBe('020000000000002b');
  write();
  expect([...data]).toEqual([['unrelated', 'value']]);
});

it('keeps prior progress in memory when a write exceeds quota', () => {
  const { setItem } = store('020000000000002a');
  setItem.mockImplementation(() => {
    throw new Error('quota');
  });
  remember(3);
  expect(temporary()).toBe(true);
  expect(progress()).toBe('020100000000002a');
  remember(2);
  expect(progress()).toBe('021100000000002a');
  write();
  expect(progress()).toBe('0000000000000000');
});
