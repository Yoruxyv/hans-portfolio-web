// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export default {
  forbidden: [
    {
      name: 'shared-primitives-only',
      severity: 'error',
      from: { path: '^src/shared/' },
      to: { path: '^(?:src/(?!shared/)|scripts/)' },
    },
    {
      name: 'sky-core-stays-portable',
      severity: 'error',
      from: { path: '^src/sky/core/' },
      to: { path: '^src/(?!sky/core/|shared/)' },
    },
    {
      name: 'source-does-not-import-tools',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^(?:tests|scripts)/' },
    },
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'browser-stays-client-side',
      severity: 'error',
      from: {
        path: '^src/(?:browser/|sky/(?!build/|moonkeeper/moonkeeper-paths\\.ts$)(?!.*\\.d\\.ts$).+\\.ts$|(?:profile|projects|contributions|evidence)/[^/]+\\.browser\\.ts$)',
      },
      to: {
        path: '^(?:scripts/|src/(?:activity|content|components|contributions|evidence|pages|profile|projects)/(?![^/]+\\.browser\\.ts$)|src/sky/(?:build/|moonkeeper/moonkeeper-paths\\.ts$))',
      },
    },
    {
      name: 'acquisition-does-not-depend-on-ui',
      severity: 'error',
      from: {
        path: '^scripts/github/(?!(?:activity|contributions|profile)/sync\\.ts$)',
      },
      to: {
        path: '^src/(?:(?:browser|components|pages|sky)/|content/(?!projects\\.json$|provenance\\.json$)|evidence/(?!tachyron/record\\.json$)|profile/(?!(?:identity|snapshot)\\.ts$)|projects/(?!definition\\.ts$)|activity/(?!model\\.ts$))',
      },
    },
    {
      name: 'portable-domain',
      severity: 'error',
      from: { path: '^src/contributions/model' },
      to: { path: '^scripts/|^src/(?!profile/identity\\.ts$)' },
    },
    {
      name: 'identity-has-no-dependencies',
      severity: 'error',
      from: { path: '^src/profile/identity\\.ts$' },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
