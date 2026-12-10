# Search and sharing verification

Use `npm run build` for local and preview sites. It emits a static `noindex` directive, leaves the site crawlable so search engines can read that directive, and omits the sitemap advertisement. Its canonical and sitemap still identify the intended public homepage.

Use `npm run build:release` for the indexable release artifact and `npm run quality` to verify it locally. Publish that artifact only to the intended canonical host. The default canonical is the GitHub Pages project URL. For a different host, set `PORTFOLIO_CANONICAL_URL` to the complete HTTPS homepage URL. The release base defaults to that URL's path. If you set `PORTFOLIO_BASE`, it must match the canonical path. The quality command passes the effective base to its build and verification steps. When running the link checker, browser suite, or Lighthouse separately against a release artifact, set `PORTFOLIO_BASE` to that artifact's base. Both root and project-path homepages use a final slash.

The sharing card uses the repository’s credited reproduction of _The Starry Night_, Manrope, and the header’s celestial motif. Its 1200 × 630 canvas keeps the name, caption, and star at least 95 pixels from the nearest edge and clear of the bottom overlay area. Regenerate the JPEG and favicon fallbacks with `npx --no-install tsx scripts/media/generate-identity.ts`. [Artwork and typography sources](./evidence-and-credits.md)

Highlighted projects select their technologies in `src/content/projects.json`. At build time, the resolver uses the pinned Simple Icons package to resolve the visible labels. Astro renders marks at 13 pixels. Unknown names remain text. Dart and Flutter embed Google's supplied white marks with clear space and an adjacent trademark notice. Review brand terms when adding a technology or updating the package. [Technology mark sources and exceptions](./evidence-and-credits.md#technology-marks)

## After an approved deployment

Set `SITE_URL` to the deployed canonical URL, including its final slash. These commands read the server output without a browser.

```bash
SITE_URL='https://yoruxyv.github.io/hans-portfolio-web/'
curl -fsS -D seo-page.headers "$SITE_URL" -o seo-page.html
grep -oE '<title>[^<]*|<(meta|link|script)[^>]*(description|canonical|og:|twitter:|rel="icon"|rel="apple-touch-icon"|application/ld\+json)[^>]*' seo-page.html
curl -fsS "${SITE_URL}sitemap.xml"
curl -fsS "${SITE_URL}robots.txt"
ORIGIN="$(printf '%s' "$SITE_URL" | sed -E 's#(https://[^/]+).*#\1#')"
curl -sS -i "$ORIGIN/robots.txt"
OG_IMAGE="$(sed -n 's/.*<meta property="og:image" content="\([^"]*\)".*/\1/p' seo-page.html)"
test -n "$OG_IMAGE"
curl -fsSI "$OG_IMAGE"
```

- Confirm the final HTTPS URL, canonical, `og:url` and sitemap entry agree. Check the page for conflicting `X-Robots-Tag` headers. The image should return a successful response with `Content-Type: image/jpeg`.
- Crawlers fetch `/robots.txt` at the origin root. On a shared GitHub Pages origin, the project’s subdirectory robots file can be inspected at its build path. Submit its HTTPS sitemap URL in Google Search Console and verify that the origin-root rules permit the project path.
- Check the linked `WebSite`, `ProfilePage`, and `Person` entities on the deployed URL. Review the result separately for Google feature eligibility. [Schema Markup Validator](https://validator.schema.org/) · [Google Rich Results Test](https://search.google.com/test/rich-results)
- Check the title, description, card crop, and public image with LinkedIn and Meta, then paste the URL into a private Discord test channel you control and check an X draft without publishing it. [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/) · [Meta Sharing Debugger](https://developers.facebook.com/tools/debug/)
- Inspect the favicon in light and dark tabs at the browser’s ordinary 16 px tab size. Confirm the star stays distinct and the PNG and Apple Touch Icon URLs are reachable.
