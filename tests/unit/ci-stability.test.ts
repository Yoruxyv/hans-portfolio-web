import { expect, it } from 'vitest';
import { transientAptFailure } from '../../scripts/quality/browser-runtime';
import {
  classifyLink,
  introducedUrls,
  normalizeUrl,
  renderedInventory,
} from '../../scripts/quality/external-links';

it('retries known APT transport errors and surfaces package resolution failures immediately', () => {
  expect(transientAptFailure('Err:1  503 Service Unavailable [IP: 8.8.8.8 80]')).toBe(
    true,
  );
  expect(transientAptFailure('Temporary failure resolving archive.ubuntu.com')).toBe(
    true,
  );
  expect(transientAptFailure('E: Unable to locate package libavcodec62')).toBe(false);
  expect(
    transientAptFailure(
      'Connection timed out\nE: libgtk-4-1 has no installation candidate',
    ),
  ).toBe(false);
});

it('checks new and changed destinations once and rejects URLs with credentials', () => {
  const known = 'https://github.com/owner/repo';
  expect(
    introducedUrls([known], [known, known + '/pull/1', known + '/pull/1']),
  ).toEqual([known + '/pull/1']);
  expect(normalizeUrl(known + '#readme')).toBe(known);
  expect(normalizeUrl('https://user:secret@github.com/owner')).toBeUndefined();
  expect(normalizeUrl('file:///tmp')).toBeUndefined();
});

it('requires exact revision and three fresh production observations', () => {
  const now = Date.parse('2026-12-10T04:37:00Z');
  const observedAt = '2026-12-10T03:24:00Z';
  const inventory = {
    revision: 'main',
    production: true,
    observations: [observedAt, observedAt, observedAt],
    urls: ['https://github.com/Yoruxyv/tachyron'],
  };
  expect(renderedInventory(inventory, 'main', true, now)).toEqual(inventory.urls);
  expect(() => renderedInventory(inventory, 'other', true, now)).toThrow('revision');
  expect(() => renderedInventory(inventory, 'main', false, now)).toThrow('mode');
  expect(() =>
    renderedInventory(inventory, 'main', true, now + 37 * 3_600_000),
  ).toThrow('stale');
  expect(() =>
    renderedInventory({ ...inventory, observations: [observedAt] }, 'main', true, now),
  ).toThrow('observations');
  expect(() =>
    renderedInventory({ ...inventory, urls: ['file:///tmp'] }, 'main', true, now),
  ).toThrow('Malformed');
});

it('distinguishes broken destinations, retryable responses, and inconclusive responses', () => {
  expect(classifyLink({ code: 404, text: 'Not found' })).toBe('broken');
  expect(classifyLink({ code: 410, text: 'Gone' })).toBe('broken');
  expect(classifyLink({ code: 429, text: 'Rate limit' })).toBe('transient');
  expect(classifyLink({ code: 503, text: 'Unavailable' })).toBe('transient');
  expect(classifyLink({ text: 'Timeout' }, true)).toBe('transient');
  expect(classifyLink({ code: 403, text: 'Forbidden' })).toBe('inconclusive');
});
