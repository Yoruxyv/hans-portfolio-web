// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { isolateMicrosoftAptSource } from '../../../scripts/ci/browser-apt';

const microsoft =
  'deb [arch=amd64,arm64,armhf signed-by=/usr/share/keyrings/microsoft-prod.gpg] https://packages.microsoft.com/ubuntu/24.04/prod noble main';
const ubuntu = 'deb https://archive.ubuntu.com/ubuntu noble main universe';
const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

function fixture(contents?: string) {
  const directory = mkdtempSync(join(tmpdir(), 'portfolio-apt-'));
  directories.push(directory);
  const source = join(directory, 'microsoft-prod.list');
  const ubuntuSource = join(directory, 'ubuntu.list');
  writeFileSync(ubuntuSource, ubuntu);
  if (contents !== undefined) writeFileSync(source, contents);
  return { source, ubuntuSource, isolated: source + '.portfolio.disabled' };
}

function moveWithoutOverwrite(from: string, to: string) {
  copyFileSync(from, to, constants.COPYFILE_EXCL);
  unlinkSync(from);
}

it('isolates only the verified Microsoft source and restores it on every run', async () => {
  const contents = `# Microsoft packages\r\n${microsoft} # Noble\r\n`;
  const { source, ubuntuSource, isolated } = fixture(contents);
  const install = vi.fn(() => {
    expect(existsSync(source)).toBe(false);
    expect(readFileSync(isolated, 'utf8')).toBe(contents);
    expect(readFileSync(ubuntuSource, 'utf8')).toBe(ubuntu);
    return Promise.resolve();
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    await isolateMicrosoftAptSource(install, source, moveWithoutOverwrite);
    expect(readFileSync(source, 'utf8')).toBe(contents);
    expect(existsSync(isolated)).toBe(false);
  }
  expect(install).toHaveBeenCalledTimes(2);
});

it('restores the source and propagates an installation failure', async () => {
  const { source, isolated } = fixture(microsoft);
  const error = new Error('APT rejected the archive signature');
  await expect(
    isolateMicrosoftAptSource(
      () => Promise.reject(error),
      source,
      moveWithoutOverwrite,
    ),
  ).rejects.toBe(error);
  expect(readFileSync(source, 'utf8')).toBe(microsoft);
  expect(existsSync(isolated)).toBe(false);
});

it.each([
  undefined,
  '# disabled',
  `${microsoft}\n${ubuntu}`,
  microsoft.replace('/prod', '/prod-other'),
])(
  'leaves absent, inactive, mixed and nonmatching sources alone (%s)',
  async (contents) => {
    const { source } = fixture(contents);
    const install = vi.fn().mockResolvedValue(undefined);
    const move = vi.fn();
    await isolateMicrosoftAptSource(install, source, move);
    expect(install).toHaveBeenCalledTimes(1);
    expect(move).not.toHaveBeenCalled();
  },
);

it('protects an existing backup from overwrite', async () => {
  const { source, isolated } = fixture(microsoft);
  writeFileSync(isolated, 'existing backup');
  const install = vi.fn().mockResolvedValue(undefined);
  await expect(
    isolateMicrosoftAptSource(install, source, moveWithoutOverwrite),
  ).rejects.toMatchObject({
    code: 'EEXIST',
  });
  expect(install).not.toHaveBeenCalled();
  expect(readFileSync(source, 'utf8')).toBe(microsoft);
  expect(readFileSync(isolated, 'utf8')).toBe('existing backup');
});

it('preserves the backup if its original path was recreated during installation', async () => {
  const { source, isolated } = fixture(microsoft);
  const install = () => {
    writeFileSync(source, 'new configuration');
    return Promise.resolve();
  };
  await expect(
    isolateMicrosoftAptSource(install, source, moveWithoutOverwrite),
  ).rejects.toMatchObject({
    code: 'EEXIST',
  });
  expect(readFileSync(source, 'utf8')).toBe('new configuration');
  expect(readFileSync(isolated, 'utf8')).toBe(microsoft);
});

it('rejects a non-regular source before running the installer', async () => {
  const { source } = fixture();
  mkdirSync(source);
  const install = vi.fn().mockResolvedValue(undefined);
  await expect(
    isolateMicrosoftAptSource(install, source, moveWithoutOverwrite),
  ).rejects.toThrow();
  expect(install).not.toHaveBeenCalled();
});
