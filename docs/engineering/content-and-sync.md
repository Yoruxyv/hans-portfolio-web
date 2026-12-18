# Content and GitHub synchronization

## Change the portfolio

Run `npm run content:check` after editing content. Use `npm run dev` for local preview or run `npm run build` then `npm run preview` to inspect the static output.

| Change                                         | Edit                                                                                                                                                                                                                                                                                                                                                                                                              | Verify                                                                                        |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Add a project                                  | Add a verified public repository ID and slug to [projects.json](../../src/content/projects.json). A highlighted card needs a screenshot key and caption.                                                                                                                                                                                                                                                          | Preview the card and check the authenticated artifact for repository changes.                 |
| Hide, reorder, or feature a card               | Change `highlighted`, move the record in the array, or change `card.variant` in [projects.json](../../src/content/projects.json). Set at most one visible card to `featured`.                                                                                                                                                                                                                                     | Preview narrow and wide layouts.                                                              |
| Change Recent work eligibility                 | Personal projects are automatic. Use `recentWork` in [projects.json](../../src/content/projects.json) for [exceptions](#activity-timeline).                                                                                                                                                                                                                                                                       | Refresh profile then activity and check the live build.                                       |
| Edit project writing or links                  | Edit the copy in each locale's `projects.json` and the links in [projects.json](../../src/content/projects.json). The `repository` source uses the verified live destination.                                                                                                                                                                                                                                     | Preview the card and its details.                                                             |
| Replace a screenshot                           | Update [provenance.json](../../src/content/provenance.json) and [project screenshot files](../../src/assets/project-screenshots). Update the card key or caption if needed.                                                                                                                                                                                                                                       | Preview with `npm run media:inspect`, then run the content and built asset checks.            |
| Edit the profile                               | Use [profile.json](../../src/content/profile.json) for shared profile records and their catalog keys. Edit the referenced biography, interests, invitation, and hidden note in the locale catalogs. The letter uses the given name as its signature. Keep public contact approval in [contact.json](../../src/profile/contact.json) and approved GitHub identity in [identity.ts](../../src/profile/identity.ts). | Preview About, the hero, and the hidden window.                                               |
| Add or edit a contribution story               | Edit [stories.json](../../src/content/stories.json). Enter the repository, PR number, and date once. Pin evidence links to full Git commits. Write the narrative in each locale’s `contributions.json`.                                                                                                                                                                                                           | Preview the story and its details.                                                            |
| Refresh the GitHub avatar and repository facts | Run `npm run sync:profile` with the approved read credential. Use `npm run sync` to refresh all three snapshots.                                                                                                                                                                                                                                                                                                  | Build with `PORTFOLIO_REQUIRE_LIVE=1` and run the asset and live reconciliation checks below. |
| Edit global colors or the animation default    | Edit [tokens.css](../../src/styles/tokens.css) for theme tokens. The interactive motion default is in [start.ts](../../src/browser/start.ts).                                                                                                                                                                                                                                                                     | Run `npm run style` and preview both normal and reduced motion.                               |

Keep the dated [historical contribution fixture](../../src/contributions/historical.json) and [Tachyron records](../../src/evidence/tachyron) intact.

### Editing translations

The [locale catalogs](../../src/i18n/locales) contain English, Bahasa Indonesia, and Simplified Chinese copy. Add the same semantic key to the matching feature file in all three directories. Keep named placeholders such as `{name}` intact and move them within the sentence as needed. For styled copy, use the supported `<em>`, `<strong>`, `<b>`, `<br>`, `<time>`, and `<link>` markers supplied by the component.

Keep repository identities, dates, numeric observations, and pinned evidence links in the shared records. Fields prefixed with `@i18n:` reference localized editorial copy by semantic key. The evidence comparing English and Indonesian upstream UI preserves both original examples and their language attributes. The Astro build renders all three routes from the same snapshot files. Interactive controls receive only the text they need from the rendered page.

Run `npm test -- tests/unit/content/i18n.test.ts`, `npm run build:release`, and `npm run links:check` after changing the catalogs. Review `/`, `/id/`, and `/zh/` in the supported layouts. If Chinese copy adds glyphs, update the Noto Sans SC subsets and the deferred subset’s Unicode ranges before running `npm run assets:check`. Regenerate the localized social cards with `npx --no-install tsx scripts/media/generate-identity.ts` if the sharing headline changes.

### Preparing a screenshot

From the repository root, inspect a local capture before changing the catalog. Cite a pinned source and record the applicable rights. Use a new local path if you want the helper to write a lossless WebP. The default preview only reads the input.

```powershell
npm run media:inspect -- ./capture.png --source "https://example.org/source" --rights "Original screenshot by the project author" --webp
```

Use `--replace <screenshot-key>` to estimate replacement instead of addition. Include `--output ./capture.webp` to write the derivative. The helper rejects existing destinations. Keep both the original and derivative in `src/assets/project-screenshots/` if converting an upstream file, and record the original Git blob and byte facts in provenance. The static build serves the screenshots selected by the visible cards. Run `npm run content:check` before committing.

## Local preview commands

Run these examples in the repository root with Node 24 and `npm ci` already completed. Open the URL printed by Astro and stop the server with `Ctrl+C`. Offline development uses the bundled data. Authenticated development refreshes all three public snapshots once per launch, then starts Astro with live data enabled. `npm run dev:live -- --port 4325` passes a port through to Astro.

### Windows PowerShell

```powershell
# Offline development
$env:PORTFOLIO_REQUIRE_LIVE = '0'
npm run dev

# Authenticated live development. Sign in once if GH_TOKEN is unset.
gh auth login --hostname github.com
npm run dev:live

# Offline static preview
$env:PORTFOLIO_REQUIRE_LIVE = '0'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Static build failed.' }
npm run preview
```

### Linux Bash

```bash
# Offline development
PORTFOLIO_REQUIRE_LIVE=0 npm run dev

# Authenticated live development. Sign in once if GH_TOKEN is unset.
gh auth login --hostname github.com
npm run dev:live

# Offline static preview
PORTFOLIO_REQUIRE_LIVE=0 npm run build && npm run preview
```

### Live static preview

After a successful live development refresh, stop the dev server and build with the snapshots it just wrote. The build and preview default to the production root path. Snapshot acquisition handles authentication.

```powershell
# Windows PowerShell
$env:PORTFOLIO_REQUIRE_LIVE = '1'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Live build failed.' }
npm run preview
Remove-Item Env:PORTFOLIO_REQUIRE_LIVE
```

```bash
# Linux Bash
PORTFOLIO_REQUIRE_LIVE=1 npm run build && npm run preview
```

## Refresh

Use `npm run sync` to fetch snapshots without starting a server. The sync entry points read `GH_TOKEN`. If an authorized token is already in your environment, run the command directly. Otherwise PowerShell users can set `$env:GH_TOKEN = (gh auth token --hostname github.com)` temporarily and remove it with `Remove-Item Env:GH_TOKEN` after the command. In Bash, run `( token=$(gh auth token --hostname github.com) && GH_TOKEN="$token" npm run sync )`. Keep credentials out of committed files and logs. `npm run sync:profile` refreshes just the public profile, avatar and approved project metadata.

The contribution archive and profile each carry a successful observation time and a separate validated schema. Live build readers allow 36 hours of age and five minutes of future clock drift. Each refresh validates a complete result and renames a temporary file over the previous snapshot. The downloadable site artifact contains the approved public projection and locally served media. The source checkout ignores generated JSON.

## Eligibility and recovery

The contribution archive follows the [contribution domain](../../src/contributions/model.ts) and [reconciliation routine](../../scripts/github/contributions/synchronize.ts). It covers public merged PRs by the approved GitHub author where the destination has more than 100 stars and falls outside the excluded owner policy. The public search link and API discovery share the same owner exclusions. The refresh verifies destination ownership again against current repository metadata. The search and examined counts in the snapshot describe the external candidates returned by that query. Search partitions disjoint UTC creation ranges when the search cap is reached. Candidate identities, pagination, current destination metadata and changed-file totals must reconcile before publication.

The search result is the discovery boundary and may lag GitHub activity. A fully reconciled result with zero qualifying contributions fails closed for maintainer review.

[Classification](../../scripts/github/contributions/classify.ts) uses changed paths and inline diffs from the existing GitHub file listing. Translation catalogs contribute Localization. Translated guides contribute both Localization and Documentation. Complete patches can show that a locale registration, catalog import, locale-list assertion or synchronization list supports the translation. Independent behavior changes and executable regression fixtures contribute Code. A mixed-purpose PR can earn several categories. A PR with insufficient evidence can keep an empty category list and still appears under **All work**. Live build verification reconciles labels and filter counts with the published snapshot. [GitHub pull request file response](https://docs.github.com/en/rest/pulls/pulls#list-pull-requests-files)

The [profile observer](../../scripts/github/profile/observe.ts) reads the approved GitHub account by stable ID and verifies the public repositories selected for highlights or Recent work by ID. The [avatar downloader](../../scripts/github/profile/avatar.ts) limits direct requests and redirects to the same account on GitHub’s avatar origin. It uses an independent credential-free request, applies transfer and decode limits, and prepares a WebP of at most 48,000 bytes. The static avatar route uses the WebP SHA-256 in its path. Curated writing and pinned benchmark destinations stay in their owned files.

A fixture build serves the bundled PNG, historic contribution rows and curated project links. A failed live refresh leaves the prior verified snapshot for that data source, and failed release verification leaves the prior published artifact in place. Resolve scope, access or validation errors, then rerun acquisition. Use the observed timestamp from the verified response when inspecting freshness.

The existing daily workflow and manual trigger provide a refresh path for static hosting. Generated snapshots provide evidence through workflow artifacts. Empty heartbeat commits would add repository activity without a new public observation.

## Language registry maintenance

The [generated registry](../../scripts/github/contributions/linguist/registry.json) projects language names, types, filenames, extensions and interpreters from GitHub Linguist. Lookup uses an exact basename first, then the longest known extension, then a shebang if the patch exposes the first line. It returns language candidates for the purpose rules. [Pinned Linguist v9.8.1 dataset](https://github.com/github-linguist/linguist/blob/c09135bc6c34671e03daa576b228b2f8863ab44d/lib/linguist/languages.yml)

To upgrade, choose a published Linguist release and update the release, immutable commit SHA and both input SHA-256 digests in the [generator](../../scripts/github/contributions/linguist/generate.ts). Compare the checked-in MIT notice with the notice at the new commit. If it changed, review the change and replace the checked-in copy. Run `npm run languages:generate` from the repository root and rerun it to verify identical output. The generator verifies the local notice, verifies the downloaded `languages.yml` against its pinned digest, and writes the validated registry projection. Regular builds and synchronization read the checked-in JSON and have no Linguist runtime dependency. [Pinned upstream MIT notice](https://github.com/github-linguist/linguist/blob/c09135bc6c34671e03daa576b228b2f8863ab44d/LICENSE) · [Checked-in notice](../../scripts/github/contributions/linguist/LICENSE)

## Classification policy

- Programming and markup candidates can contribute Code. SQL, Protocol Buffer, GraphQL, Caddyfile and Nginx carry engineering definitions even where Linguist calls them data. A name shared by code and unrelated data needs patch evidence. Root GitHub Actions workflows, Compose and Kustomize manifests need a complete patch with changed settings. Partial fragments in shared manifests can remain uncategorized.
- Documentation extensions, ordinary test fixture directories, dedicated translation formats, locale paths and Android resource qualifiers identify common file roles. A profile-only roster entry in `CONTRIBUTORS.md` stays uncategorized.
- A complete patch and a changed catalog or translated guide can establish that simple registration, imports, language picker entries, locale-list assertions or sync-list entries support localization. An unrelated source edit or new written guidance retains its own category. A locale picker-shaped record alone needs a localization path or catalog binding.

## Exceptional classifications

Use the audited PR's title, description, complete changed-file list and relevant diffs to establish its purpose. Replay the same inputs through `classifyAutomatically` and through `classify`, then compare each result with the reviewed category set. Remove a redundant [override](../../scripts/github/contributions/overrides.json) when the automatic result matches that set. Retain a stable PR node ID entry only when the evidence supports a specific correction and general rules would risk misclassifying unrelated contributions. Record the competing interpretation and link to the PR's file diff. Recheck the live labels and counts after a registry or rule update.

PR metadata can explain an otherwise ambiguous diff during review. The xDSL description explains that deleting an ignore entry restores enforcement, while the `feat(pages)` prefix on OpenCodeReview #2112 describes a UI translation with supporting code. Titles, descriptions and repository labels can use different conventions or be incomplete. Automatic categories use paths and patches, and reviewed exceptions record supporting metadata alongside the diff. [xDSL #6422](https://github.com/xdslproject/xdsl/pull/6422) · [OpenCodeReview #2112](https://github.com/alibaba/open-code-review/pull/2112)

## Activity timeline

“What I've been busy with.” shows up to four verified merges from the last 30 days. The [event reader](../../scripts/github/activity/events.ts) checks up to three pages of 100 public events. GitHub can return short pages with a next link and limits the timeline to [300 events in 30 days](https://docs.github.com/en/rest/activity/events?apiVersion=2026-03-10). Older activity can fall off a busy timeline. Public events can arrive late. The UTC sync time records the last successful observation.

Personal public repositories qualify automatically unless forked, archived or explicitly excluded. [Catalog](../../src/content/projects.json) decisions take precedence by repository ID. To exclude a repository, set `recentWork: false`. For an unlisted project, add a record with its editorial `id`, `name`, `repository` (numeric ID and slug), `highlighted: false` and `recentWork: false`. No card is required. External projects such as PanganKita need explicit `recentWork: true` approval. Discovery leaves the highlighted cards and contribution archive unchanged.

The [observer](../../scripts/github/activity/observe.ts) deduplicates [merged and closed PR events](https://docs.github.com/en/rest/using-the-rest-api/github-event-types#pullrequestevent) by repository ID and PR number. The PR must confirm a merge by the approved author into the current default branch. Its base repository supplies the stable ID, owner, public status and name without a separate repository lookup. The observer checks labels, titles and changed paths for maintenance work. An old closure can precede a later merge missing from the feed. Read PR details for each distinct candidate in the bounded event window, sort by confirmed merge time, ascending repository ID and descending PR number, then reconcile changed files in that order until four entries qualify. The result covers discovered candidates only. Titles use at most 160 UTF-16 units and never split a surrogate pair.

The snapshot carries the verified owner ID and repository name for unlisted personal projects. Astro uses that name for the label and PR link, preserving curated names for catalog projects. A valid empty snapshot displays an explicit empty state. Fixture builds omit the live section. Missing, stale or invalid production snapshots fail live verification.

Run `npm run sync:activity` to recompute just the recent feed using a fresh verified profile snapshot. It shares the authenticated API client and atomic publication with the other acquisition commands.

## Snapshot handoff

```mermaid
flowchart LR
  API[Authenticated GitHub client] --> Search[Search and classify external merges]
  API --> Profile[Observe approved account and projects]
  API --> Activity[Check public events against PR details]
  Search --> C[Contribution snapshot]
  Profile --> P[Profile snapshot and avatar]
  P --> Activity
  Activity --> A[Activity snapshot]
  C --> Build[Live Astro build]
  P --> Build
  A --> Build
  Build --> Check[Live reconciliation]
```

These arrows show inputs. The [sync command](../../package.json) runs contributions, profile and activity in sequence and stops on error. [JSON publication](../../scripts/github/publish.ts) uses a temporary file beside the destination and renames it. That protects an individual file. If activity fails, earlier stages may already have published. Check observation times and the approved account before retrying. Rebuild and run [live reconciliation](../../scripts/build/check-live-build.ts) against the same inputs. Keep [client credentials](../../scripts/github/client.ts) out of browser modules and diagnostic attachments.
