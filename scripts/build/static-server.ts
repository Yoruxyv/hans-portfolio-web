// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { gzipSync } from 'node:zlib';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import type { AddressInfo } from 'node:net';
import { siteBase } from './site-base';

const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glsl': 'text/plain; charset=utf-8',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
};

/**
 * Serve a static directory on loopback under the configured URL base.
 * @param port - Zero asks the OS for an available port.
 * @returns The bound URL and a close function to await in a finally block.
 */
export async function startServer(folder = 'dist', port = 0, base = '/') {
  const dir = resolve(folder);
  const prefix = siteBase(base);
  const server = createServer((request, response) => {
    async function send() {
      try {
        const path = decodeURIComponent(
          new URL(request.url ?? '/', 'http://localhost').pathname,
        );
        if (!path.startsWith(prefix) || path.includes('\\') || path.includes('\0')) {
          response.writeHead(404).end();
          return;
        }
        let file = resolve(dir, path.slice(prefix.length));
        if (file !== dir && !file.startsWith(dir + sep)) {
          response.writeHead(404).end();
          return;
        }
        let content: Buffer;
        try {
          content = await readFile(file);
        } catch {
          file = resolve(file, 'index.html');
          content = await readFile(file);
        }
        const contentType = mime[extname(file)] ?? 'application/octet-stream';
        const canCompress = /^(?:text\/|application\/javascript)/.test(contentType);
        const acceptsGzip = request.headers['accept-encoding']
          ?.split(',')
          .some((value) => value.trim() === 'gzip');
        response.setHeader('content-type', contentType);
        if (canCompress) response.setHeader('vary', 'Accept-Encoding');
        if (canCompress && acceptsGzip) {
          response.setHeader('content-encoding', 'gzip');
          response.end(gzipSync(content));
        } else response.end(content);
      } catch {
        response.writeHead(404).end();
      }
    }
    send().catch(() => response.destroy());
  });
  await new Promise<void>((ready, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', ready);
  });
  const address = server.address();
  if (!address || typeof address === 'string')
    throw new Error('Unable to determine preview address.');
  const { port: bound } = address satisfies AddressInfo;
  return {
    url: `http://127.0.0.1:${bound}${prefix}`,
    close: () =>
      new Promise<void>((done, fail) => {
        server.close((error) => {
          if (error) fail(error);
          else done();
        });
        server.closeAllConnections();
      }),
  };
}
