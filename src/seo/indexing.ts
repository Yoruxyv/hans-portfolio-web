export const indexable =
  import.meta.env.PROD &&
  import.meta.env.MODE === 'release' &&
  process.env.PORTFOLIO_VISUAL_CONTENT !== '1';
