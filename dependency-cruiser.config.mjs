export default {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'browser-stays-client-side',
      severity: 'error',
      from: { path: '^src/(browser|sky)/' },
      to: { path: '^(scripts|src/(content|components|contributions|evidence|pages))/' },
    },
    {
      name: 'acquisition-does-not-depend-on-ui',
      severity: 'error',
      from: { path: '^scripts/github/' },
      to: { path: '^src/(browser|components|content|pages|sky)/' },
    },
    {
      name: 'portable-domain',
      severity: 'error',
      from: { path: '^src/contributions/model' },
      to: { path: '^(src|scripts)/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
