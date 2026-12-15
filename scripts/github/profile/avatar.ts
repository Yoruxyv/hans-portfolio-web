// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { githubAccount } from '@/profile/identity';
import { avatarByteLimit } from '@/profile/snapshot';
import { GitHubError } from '../client';

const origin = 'https://avatars.githubusercontent.com';
const accountPath = `/u/${githubAccount.id}`;
const byteLimit = 2_000_000;
const maxPixels = 2_048 ** 2;
const mediaTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function trustedAvatar(source: string, base?: URL) {
  const url = URL.parse(source, base);
  if (!url || url.origin !== origin || url.pathname !== accountPath)
    throw new GitHubError('Avatar URL does not identify the approved GitHub account.');
  if (url.username || url.password || url.hash)
    throw new GitHubError('Avatar URL contains unsupported credentials or fragments.');
  return url;
}

async function requestAvatar(
  url: URL,
  fetcher: typeof fetch,
  signal: AbortSignal,
  redirectsLeft = 2,
): Promise<Response> {
  const response = await fetcher(url, {
    signal,
    redirect: 'manual',
    credentials: 'omit',
    headers: { accept: 'image/png, image/jpeg, image/webp' },
  });
  if (![301, 302, 303, 307, 308].includes(response.status)) return response;
  const location = response.headers.get('location');
  await response.body?.cancel();
  if (!location || redirectsLeft === 0)
    throw new GitHubError('Avatar redirect could not be followed safely.');
  return requestAvatar(
    trustedAvatar(location, url),
    fetcher,
    signal,
    redirectsLeft - 1,
  );
}

async function collect(reader: ReadableStreamDefaultReader<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    size += chunk.value.byteLength;
    if (size > byteLimit)
      throw new GitHubError('Avatar download exceeds its byte limit.');
    chunks.push(chunk.value);
  }
  return Buffer.concat(chunks, size);
}

async function bodyBytes(response: Response) {
  const contentType = response.headers.get('content-type')?.split(';')[0] ?? '';
  if (!response.ok || !mediaTypes.has(contentType)) {
    await response.body?.cancel();
    throw new GitHubError(
      'GitHub avatar response did not contain an approved raster type.',
    );
  }
  if (Number(response.headers.get('content-length')) > byteLimit) {
    await response.body?.cancel();
    throw new GitHubError('Avatar download exceeds its byte limit.');
  }
  const reader = response.body?.getReader();
  if (!reader) throw new GitHubError('GitHub avatar response was empty.');
  try {
    return await collect(reader);
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function rasterSignature(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'jpeg';
  if (
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'webp';
  throw new GitHubError('Avatar bytes are not an approved raster format.');
}

async function optimizedAvatar(input: Buffer) {
  const signature = rasterSignature(input);
  const image = sharp(input, { failOn: 'error', limitInputPixels: maxPixels });
  const { format, width, height, pages = 1 } = await image.metadata();
  if (format !== signature || pages !== 1)
    throw new GitHubError('GitHub avatar must contain one approved raster image.');
  if (!width || width !== height || width < 64 || width > 2_048)
    throw new GitHubError('GitHub avatar dimensions are unsupported.');
  const resized = image.resize({
    width: 460,
    height: 460,
    fit: 'inside',
    withoutEnlargement: true,
  });
  for (const quality of [88, 82, 76]) {
    const { data, info } = await resized
      .clone()
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });
    if (data.length <= avatarByteLimit)
      return {
        webp: data.toString('base64'),
        sha256: createHash('sha256').update(data).digest('hex'),
        width: info.width,
        height: info.height,
      };
  }
  throw new GitHubError('Optimized avatar exceeds its byte budget.');
}

/**
 * Fetch the approved avatar URL without forwarding GitHub API credentials.
 * @param fetcher - Independent image transport, including for redirect checks.
 * @param signal - Cancels network work. The default expires after 12 seconds.
 * Image processing has separate size limits and does not consume this signal.
 * @returns Optimized avatar data and metadata for the profile snapshot.
 * @throws GitHubError for an untrusted source, failed transfer or invalid image.
 */
export async function acquireAvatar(
  source: string,
  fetcher = fetch,
  signal = AbortSignal.timeout(12_000),
) {
  try {
    const response = await requestAvatar(trustedAvatar(source), fetcher, signal);
    return await optimizedAvatar(await bodyBytes(response));
  } catch (error) {
    if (error instanceof GitHubError) throw error;
    throw new GitHubError(
      'GitHub avatar request failed or returned an unreadable image.',
    );
  }
}
