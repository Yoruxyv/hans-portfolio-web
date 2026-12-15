// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      include: [
        'src/contributions/*.ts',
        'src/evidence/*.ts',
        'scripts/github/*.ts',
        'scripts/github/{activity,contributions,profile}/*.ts',
      ],
      exclude: [
        'src/contributions/*.browser.ts',
        'src/evidence/*.browser.ts',
        'scripts/github/{activity,contributions,profile}/sync.ts',
      ],
      reporter: ['text', 'json-summary', 'html'],
      thresholds: {
        statements: 90,
        functions: 90,
        lines: 90,
        branches: 90,
        'scripts/github/contributions/{search,synchronize}.ts': { branches: 95 },
        'src/contributions/model.ts': { branches: 95 },
      },
    },
  },
});
