export const releaseBuild = import.meta.env.PROD && import.meta.env.MODE === 'release';

export const indexable =
  releaseBuild &&
  process.env.PORTFOLIO_ALLOW_INDEXING === '1' &&
  process.env.VERCEL_ENV !== 'preview' &&
  process.env.PORTFOLIO_VISUAL_CONTENT !== '1';
