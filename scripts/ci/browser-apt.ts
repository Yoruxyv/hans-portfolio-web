// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';

const microsoftSource = '/etc/apt/sources.list.d/microsoft-prod.list';
const nobleMicrosoftEntry =
  /^deb(?:-src)?\s+(?:\[[^\]\r\n]+\]\s+)?https:\/\/packages\.microsoft\.com\/ubuntu\/24\.04\/prod\/?\s+noble\s+main$/;

function moveSource(from: string, to: string) {
  execFileSync('sudo', ['-n', '--', 'mv', '-nT', '--no-copy', '--', from, to], {
    stdio: 'inherit',
  });
}

function readSource(source: string) {
  let file: number;
  try {
    file = openSync(
      source,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return;
    throw error;
  }
  try {
    assert(
      fstatSync(file).isFile(),
      'Expected the Microsoft APT source to be a regular file.',
    );
    return readFileSync(file, 'utf8');
  } finally {
    closeSync(file);
  }
}

/**
 * Temporarily move only the recognized Noble feed during dependency setup.
 * Restore it in finally even when the installer rejects.
 */
export async function isolateMicrosoftAptSource(
  install: () => Promise<void>,
  source = microsoftSource,
  move = moveSource,
) {
  const contents = readSource(source);
  if (contents === undefined) return install();

  const entries = contents
    .split('\n')
    .map((line) => line.replace(/#.*/, '').trim())
    .filter(Boolean);
  if (entries.length === 0) return install();
  if (!entries.every((entry) => nobleMicrosoftEntry.test(entry))) {
    console.warn(
      'Leaving the Microsoft APT source enabled because its entries differ from the dedicated Noble feed.',
    );
    return install();
  }

  const isolated = source + '.portfolio.disabled';
  move(source, isolated);
  try {
    console.log(`Isolated ${source} for Playwright system dependency installation.`);
    await install();
  } finally {
    move(isolated, source);
    console.log(`Restored ${source}.`);
  }
}
