const pagesHome = 'https://yoruxyv.github.io/hans-portfolio-web/';

export function canonicalHome(
  value = process.env.PORTFOLIO_CANONICAL_URL ?? pagesHome,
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

export const socialImage = {
  file: 'social-card.jpg',
  width: 1200,
  height: 630,
  alt: 'Hans Valerie, developer tools and open source, beside Vincent van Gogh’s Starry Night.',
} as const;
