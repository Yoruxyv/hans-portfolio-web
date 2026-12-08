export default {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'browser-stays-client-side',
      severity: 'error',
      from: { path: '^src/(browser|sky)/' },
      to: {
        path: '^(scripts|src/(activity|content|components|contributions|evidence|pages|profile|projects))/',
      },
    },
    {
      name: 'acquisition-does-not-depend-on-ui',
      severity: 'error',
      from: { path: '^scripts/github/' },
      to: {
        path: '^src/(?:(?:browser|components|content|pages|sky)/|profile/(?!(?:identity|snapshot)\\.ts$)|projects/(?!repositories\\.ts$)|activity/(?!model\\.ts$))',
      },
    },
    {
      name: 'portable-domain',
      severity: 'error',
      from: { path: '^src/contributions/model' },
      to: { path: '^scripts/|^src/(?!profile/identity\\.ts$)' },
    },
    {
      name: 'identity-and-repositories-have-no-dependencies',
      severity: 'error',
      from: { path: '^src/(?:profile/identity|projects/repositories)\\.ts$' },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
