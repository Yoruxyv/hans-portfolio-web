// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { afterEach, expect, it, vi } from 'vitest';
import { present, type Setup } from '@/sky/experience/experience';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('releases a borrowed bitmap and clone once even if mounting finishes after abort', async () => {
  const close = vi.fn();
  const remove = vi.fn();
  class Scene {
    remove = remove;
  }
  vi.stubGlobal('HTMLElement', Scene);
  const bitmap = { close };
  vi.stubGlobal('createImageBitmap', () => Promise.resolve(bitmap));
  vi.stubGlobal('document', {
    createElement(tag: string) {
      if (tag === 'template')
        return { content: { firstElementChild: { cloneNode: () => new Scene() } } };
      if (tag === 'dialog')
        return {
          open: true,
          append: vi.fn(),
          removeAttribute: vi.fn(),
          classList: { add: vi.fn(), remove: vi.fn() },
        };
      return {};
    },
  });
  const lifetime = new AbortController();
  const entered = Promise.withResolvers<ImageBitmap | undefined>();
  const finish = Promise.withResolvers<Awaited<ReturnType<Setup>>>();
  const pending = present(
    ({ ink }) => {
      entered.resolve(ink);
      return finish.promise;
    },
    document.createElement('dialog'),
    document.createElement('button'),
    () => false,
    lifetime.signal,
    { template: document.createElement('template'), blob: new Blob() },
    undefined,
    undefined,
  );
  expect(await entered.promise).toBe(bitmap);
  expect(close).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  lifetime.abort();
  expect(close).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledOnce();
  const controls = { cancel: vi.fn(), resize: vi.fn(), sync: vi.fn() };
  finish.resolve(controls);
  await expect(pending).rejects.toBe(lifetime.signal.reason);
  expect(controls.resize).not.toHaveBeenCalled();
  expect(controls.sync).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledOnce();
});
