# Search and sharing verification

Use `npm run build` for local and preview sites. It emits a static `noindex` directive, leaves the site crawlable so search engines can read that directive, and omits the sitemap advertisement. Its canonical and sitemap still identify the intended public homepage.

The production canonical is [https://yoruxyv.dev/](https://yoruxyv.dev/) and the hosting base is `/`. `npm run build:release` checks that the hosting base matches the canonical pathname even while indexing is off. The verified Vercel package enforces `X-Robots-Tag: noindex` at the edge, which lets Lighthouse measure the release's underlying SEO before indexing is enabled. Staging and promotion verify the header alongside the artifact digests. Publish only the packaged output from Actions. After release approval, setting the GitHub Actions repository variable `PORTFOLIO_ALLOW_INDEXING=true` opts the next production apex release into indexing and sitemap advertisement. Native Vercel previews retain the HTML `noindex` directive. For a downstream host, set `PORTFOLIO_CANONICAL_URL` to the complete HTTPS homepage URL with a final slash. When running the link checker, browser suite, or Lighthouse separately against a custom artifact, set `PORTFOLIO_BASE` to the artifact's base.

The sharing card uses the repository’s credited reproduction of _The Starry Night_, Manrope, and the header’s celestial motif. The name, caption, and star fit within the centered 630 × 630 crop of the 1200 × 630 JPEG. To check the square crop, extract 630 × 630 pixels from `(285, 0)`. Regenerate the JPEG and favicon fallbacks with `npx --no-install tsx scripts/media/generate-identity.ts`. When the card changes, bump `socialImage.version` in `src/seo/site.ts` so Open Graph and X advertise a fresh image URL while the JPEG keeps its stable path. [Artwork and typography sources](../provenance/evidence-and-credits.md)

Highlighted projects select their technologies in `src/content/projects.json`. At build time, the resolver uses the pinned Simple Icons package to resolve the visible labels. Astro renders marks at 13 pixels. Unknown names remain text. Dart and Flutter embed Google's supplied white marks with clear space and an adjacent trademark notice. Review brand terms when adding a technology or updating the package. [Technology mark sources and exceptions](../provenance/evidence-and-credits.md#technology-marks)

## After an approved deployment

Set `SITE_URL` to the deployed canonical URL, including its final slash. These commands read the server output without a browser.

```bash
SITE_URL='https://yoruxyv.dev/'
curl -fsS -D seo-page.headers "$SITE_URL" -o seo-page.html
grep -oE '<title>[^<]*|<(meta|link|script)[^>]*(description|canonical|og:|twitter:|rel="icon"|rel="apple-touch-icon"|application/ld\+json)[^>]*' seo-page.html
curl -fsS "${SITE_URL}sitemap.xml"
curl -fsS "${SITE_URL}robots.txt"
curl -fsSI 'https://www.yoruxyv.dev/social-card.jpg'
OG_IMAGE="$(sed -n 's/.*<meta property="og:image" content="\([^"]*\)".*/\1/p' seo-page.html)"
test -n "$OG_IMAGE"
curl -fsSI "$OG_IMAGE"
```

- Confirm the final HTTPS URL, canonical, `og:url` and sitemap entry agree. Check the page for conflicting `X-Robots-Tag` headers. The image should return a successful response with `Content-Type: image/jpeg`.
- Confirm the pre-launch response has `X-Robots-Tag: noindex`, `/robots.txt` lets crawlers read the directive, and robots omits the sitemap declaration. After indexing approval, verify the apex omits `noindex` from its HTML and response headers, `/robots.txt` advertises the apex sitemap, and PR previews still send a `noindex` directive. The attribution lines in `robots.txt` are comments for readers.
- Check the linked `WebSite`, `ProfilePage`, and `Person` entities on the deployed URL. Review the result separately for Google feature eligibility. [Schema Markup Validator](https://validator.schema.org/) · [Google Rich Results Test](https://search.google.com/test/rich-results)
- Check the title, description, card crop, and public image with LinkedIn and Meta, then paste the URL into a private Discord test channel you control and check an X draft without publishing it. [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/) · [Meta Sharing Debugger](https://developers.facebook.com/tools/debug/)
- Inspect the favicon in light and dark tabs at the browser’s ordinary 16 px tab size. Confirm the star stays distinct and the PNG and Apple Touch Icon URLs are reachable.

## Submit to Google Search Console

1. After verifying the approved production deployment, open Search Console and select **Add property → Domain**. Enter `yoruxyv.dev`, then copy Google's verification TXT record into your DNS provider's records for the apex. Return to Search Console and click **Verify**. Keep the TXT record in DNS to retain verification. [Domain ownership verification](https://support.google.com/webmasters/answer/9008080)
2. In the verified property, open **Sitemaps**, enter `https://yoruxyv.dev/sitemap.xml` under **Add a new sitemap**, and click **Submit**. Check for **Success** after Google processes it. [Sitemaps report](https://support.google.com/webmasters/answer/7451001)
3. In **URL Inspection**, enter `https://yoruxyv.dev/`, then select **Test live URL**. Check that the page fetch succeeds and indexing is allowed. Select **Request indexing** and revisit the report to see when Google indexes the page and which canonical it selects. [URL Inspection](https://support.google.com/webmasters/answer/9012289)
