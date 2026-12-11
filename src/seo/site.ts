export function canonicalHome(
  value = process.env.PORTFOLIO_CANONICAL_URL ?? 'https://yoruxyv.dev/',
) {
  const home = URL.parse(value);
  if (
    !home ||
    home.protocol !== 'https:' ||
    home.username ||
    home.password ||
    home.href.includes('?') ||
    home.href.includes('#')
  ) {
    throw new Error(
      'PORTFOLIO_CANONICAL_URL must be an HTTPS URL without credentials, a query or a fragment.',
    );
  }
  home.pathname = home.pathname.replace(/\/*$/, '/');
  return home;
}

export function releaseBase() {
  return process.env.PORTFOLIO_BASE ?? canonicalHome().pathname;
}

export const socialImage = {
  file: 'social-card.jpg',
  version: '2',
  width: 1200,
  height: 630,
} as const;
