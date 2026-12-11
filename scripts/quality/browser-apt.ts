import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';

const microsoftSource = '/etc/apt/sources.list.d/microsoft-prod.list';
const nobleMicrosoftEntry =
  /^deb(?:-src)?\s+(?:\[[^\]\r\n]+\]\s+)?https:\/\/packages\.microsoft\.com\/ubuntu\/24\.04\/prod\/?\s+noble\s+main$/;

function moveSource(from: string, to: string) {
  execFileSync('sudo', ['-n', '--', 'mv', '-T', '--', from, to], { stdio: 'inherit' });
}

export async function isolateMicrosoftAptSource(
  install: () => Promise<void>,
  source = microsoftSource,
  move = moveSource,
) {
  const file = lstatSync(source, { throwIfNoEntry: false });
  if (!file) return install();
  assert(file.isFile(), 'Expected the Microsoft APT source to be a regular file.');

  const entries = readFileSync(source, 'utf8')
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
  assert(
    !lstatSync(isolated, { throwIfNoEntry: false }),
    'An APT source backup already exists.',
  );
  move(source, isolated);
  try {
    console.log(`Isolated ${source} for Playwright system dependency installation.`);
    await install();
  } finally {
    assert(
      !lstatSync(source, { throwIfNoEntry: false }),
      'The original APT source path was recreated during installation.',
    );
    move(isolated, source);
    console.log(`Restored ${source}.`);
  }
}
