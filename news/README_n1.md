# News and Change Notes

## update_n1 (2026-04-09)

- Navigation menu labels updated:
  - Browse -> Composers
  - Charts & stats -> Discover
  - Removed Auth menu entry
- Logged-in users now get a Logout button with double-click confirmation:
  - First click arms logout for 5 seconds
  - Second click confirms sign out
- Composer page work actions redesigned:
  - Added `streamline-ultimate:music-on-off-1` icon per work row
  - Category buttons are hidden by default and revealed with a smooth slide animation
  - Clicking the same icon again closes the action buttons
- Zibaldone full-catalog fix:
  - Work index now fetches in paged Supabase batches (1000 rows per request)
  - Search/filter now works across the full dataset, not only the first 1000 rows
- This file starts the `news/` versioned update log requested for future changes.

## update_n2 (2026-04-09)

- Composer page identity and detail updates:
  - Main composer title now uses `complete_name` when available (example: Johann Sebastian Bach)
  - Work rows now show publication date near title; fallback is `TBD`
  - Added private composer note area in a dedicated `Notes` tab (owner-only CRUD, max 500 chars)
- Composer action-row interaction update:
  - Redesigned work action row to keep icon and category controls horizontally aligned
  - Improved slide behavior so the icon shifts and action buttons reveal on the same row
- Data model updates:
  - Added `works.publication_year`
  - Added `composer_notes` table with owner-only RLS and one note per user/composer
  - Added `daily_recommendations` table with owner-only RLS and one record per user/day
- Zibaldone daily recommendation feature:
  - Added random recommendation generator button
  - Added info icon `streamline-ultimate:information-circle-bold` with hover help text
  - Recommendation is fixed for the current day (00:00 to 23:59)
  - Recommendation history excludes already-used works for the last 365 days before repeating

## update_n3 (2026-04-09)

- Composer work-card interaction refinements:
  - Increased work-card size and spacing so action buttons are clearly visible
  - Selected categories now remain visible as persistent chips on each work row
  - Category chips stay visible even when the musical-note toggle is closed
  - Improved horizontal slide behavior for category controls
- Category naming update:
  - `Bought copy` label renamed to `Record` in composer and profile UI labels
- Heard/Record detail modal enhancements:
  - Place input now works as a selectable list with defaults plus custom values
  - Default places include `Philharmonie de Paris` and `Opera de Paris`
  - Heard section includes choir controls with:
    - `streamline-ultimate:multiple-users-1` button
    - `streamline-ultimate:arrow-button-right-1` add-line button
  - Added mini-grid for multiple vocal lines (`Choir`, `Solo`, `Tenor`, etc.)
  - Vocal line name input is limited to 50 characters

## update_n4 (2026-04-09)

- Profile page notes UX update:
  - Personal notes moved into a dedicated `Notes` tab in user profile
  - Notes are no longer rendered above category tabs
  - Category tabs (`All`, `Heard`, etc.) now focus only on log entries
- Composer page sizing update:
  - Reduced per-work card size (padding and min-height) for denser listing

## update_n5 (2026-04-10)

- Heard details form re-harmonized in the modal with explicit order:
  - `Date | Place | Orchestra`
  - `Director orchestra | Choir`
  - `Metteur en scene | Comment`
- Choir now has its own field title, and the action button is symbol-only (`>>`).
- Metteur en scene and Comment now follow the same pattern:
  - dedicated field title
  - symbol-only toggle button (`>>`)
  - input/textarea appears when toggled.
- Source link field removed from Heard and Record detail forms (not part of this input workflow).
- Documentation workflow hardened:
  - README now includes a required maintenance policy.
  - Future changes must be reflected in both `README.md` and `news/README_n1.md`.

## update_n6 (2026-04-10)

- Composer Heard row UI refinements:
  - Increased horizontal spacing between the music-note toggle icon and category action buttons.
  - Reduced work-card row height to the minimum practical space by trimming cell padding.
- Wikipedia enrichment robustness update:
  - Bio fetch now tries normalized title candidates such as `First_Last` and full-name underscore variants.
  - Added fallback via MediaWiki search API when direct summary title lookup fails.
- README updated with the new enrichment strategy and the roadmap for composition-date extraction from list pages.

## update_n7 (2026-04-10)

- Added dry-run script for missing composition years:
  - `scripts/propose-wikipedia-work-dates.mjs`
  - `npm run dates:propose`
- Script behavior:
  - scans works with null `publication_year`
  - searches `List_of_compositions_by_*` pages and parses year-bearing lines
  - scores title matches conservatively and emits confidence labels
  - writes proposals to JSON report (`news/date-proposals-YYYYMMDD.json` by default)
  - does not write to DB (safe dry-run only)
- README updated with command usage and optional flags (`--composer`, `--min-score`, `--out`).

## update_n8 (2026-04-10)

- Date proposal script reliability update:
  - now reads config from `.env` and `.env.local` when available
  - supports explicit `--url` and `--key` overrides
  - supports read-only access using `VITE_SUPABASE_ANON_KEY` when service role key is not provided
  - improved error guidance when Supabase config is missing
- Wikipedia composer enrichment matching improved for comma-form names:
  - supports re-ordered forms like `Last, First Middle` -> `First Middle Last`
  - improves hit rate for summary titles such as `First_Last` variants

## update_n9 (2026-04-10)

- Added composer bio backfill utility:
  - `scripts/enrich-composer-bios.mjs`
  - `npm run bios:enrich`
- Purpose:
  - fetch missing Wikipedia summaries for composers and persist them to DB
  - useful when composer page shows no bio and a direct backfill is needed
- Supports optional filters:
  - `--composer=<name>`
  - `--limit=<n>`

## update_n10 (2026-04-10)

- Removed biography truncation across enrichment and display flows.
- Edge function now stores full Wikipedia `extract` text in `composers.bio`.
- Backfill script now writes full biography text (no trimming to preview length).
- Composer page now renders full biography text instead of preview-shortened text.

## update_n11 (2026-04-11)

- Composer page action controls redesign:
  - category buttons are now icon-only actions in the expanded row
  - icon mapping updated to requested Streamline Ultimate icons:
    - `heard`/Attended: `streamline-ultimate:binocular`
    - `record` (`bought` key): `streamline-ultimate:cd-playing`
    - `favorite`: `streamline-ultimate:smiley-smile-1-bold`
    - `alert`: `streamline-ultimate:safety-drown-hand`
  - hover helper text added for Attended/Record/Favorite
- Composer works filtering update:
  - added multi-select action filter chips (`Show all`, `Attended`, `Favorite`, `Record`, `Alert`)
  - supports selecting one or more action chips at the same time
- Missing artist suggestion flow:
  - Browse empty-search state now suggests missing composers with a prefilled mail link
  - global footer now includes an ideas/missing-artists contact section
  - contact links are configurable via `VITE_CONTACT_EMAIL`

## update_n12 (2026-04-11)

- Composer action buttons switched from icon-only to text + icon labels in the work action row:
  - `heard`: `attended` + `streamline-ultimate:binocular`
  - `record` (`bought` key): `own` + `streamline-ultimate:cd-playing`
  - `favorite`: `favorite` + `streamline-ultimate:smiley-smile-1-bold`
  - `alert`: `alert` + `streamline-ultimate:safety-drown-hand`
- Added alert hover helper text: `interested to go / in my alert list`.

## update_n13 (2026-04-11)

- Composer page contact UX update:
  - added a `here` link near composer header that jumps to footer contact section (`#footer-contact`)
- Footer reorganization:
  - redesigned as a clearer classic 3-column footer (`About`, `Contact`, `Sources`)
  - contact area now shows both:
    - a prefilled suggestion `mailto:` action
    - direct visible email address link
- Contact reliability update:
  - suggestion email now falls back to `contact@opus35.fr` when `VITE_CONTACT_EMAIL` is not set

## update_n14 (2026-04-11)

- Footer redesigned to a classic dark multi-column style inspired by enterprise website footers.
- New footer column structure:
  - `Contact`
  - `Navigation`
  - `News and info`
  - `About Opus35`
- Added bottom utility bar with quick links (`Contact us`, `Catalog`, `Account`) and copyright line.
- Preserved `#footer-contact` anchor so composer-page `here` link still jumps to contact section.

## update_n15 (2026-04-11)

- Footer contact behavior update:
  - removed footer `mailto:` actions (for users without configured mail clients)
  - added direct email display plus copy-email icon button
  - added copy feedback notice (`Email copied` / `Copy failed`)
- Footer content updates:
  - renamed `News and info` to `Sources`
  - removed `Supabase` from sources list
  - bottom utility links simplified to `My Profile` only (removed `Catalog` and `Contact us`)
- Footer color palette adjusted to match main app design tokens.

## update_n16 (2026-04-11)

- Composer not-found message updated to guide users toward the footer contact area for suggesting missing artists.

## update_n17 (2026-04-11)

- Browse empty-state message updated to:
  - `No composers match the current filters.`
  - `Did you type "..." correctly? If this artist is not present, you can suggest adding it here.`
- `here` now links to footer contact area anchor (`#footer-contact`) instead of mailto.

## update_n18 (2026-04-11)

- Discover charts improvements:
  - top composers x-axis labels rotated (45°) so long names fit
  - tooltip style updated for dark-theme readability
  - epoch-by-year chart now shows a legend for all epoch buckets
- Favicon integration:
  - extracted provided favicon package into `public/`
  - wired `index.html` to use `favicon.ico`, PNG favicon sizes, Apple touch icon, and `site.webmanifest`

## update_n19 (2026-04-11)

- Discover epoch chart upgraded from broad buckets to full epoch categories:
  - `20th Century`, `21st Century`, `Baroque`, `Classical`, `Early Romantic`, `Late Romantic`, `Medieval`, `Post-War`, `Renaissance`, `Romantic`, plus `Other`
- Added distinct color palette per epoch series in the stacked year chart.

## update_n20 (2026-04-11)

- Discover chart tooltip readability and signal improvements:
  - epoch tooltip now lists only non-zero epoch values for the hovered year
  - tooltip rendering switched to an opaque custom card so text stays readable over chart and legend

## update_n21 (2026-08-21)

- Added GitHub Actions deployment/ops workflows:
  - `.github/workflows/keepalive.yml`: nightly ping (02:00 UTC) to the Supabase REST endpoint to prevent the Free-tier project from pausing after a week of inactivity
  - `.github/workflows/backup.yml`: weekly (Sunday 03:11 UTC) `pg_dump` of the database via the Supabase connection pooler, uploaded as a 30-day-retention workflow artifact (Supabase Free keeps no backups of its own)
- Documented required repo-level Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and Secrets (`SUPABASE_DB_URL`) for these workflows in `README.md`

## update_n22 (2026-12-27)

- Social: unique usernames, user search, `/social` page, concert requests with a notification bell, companions shown in the journal. Why: log concerts attended together, only with the other person's consent.
- Mobile: one-line header with burger menu on scroll; the note icon now covers the work text so all actions fit.
- Dates: years from Wikipedia and Wikidata, cross-checked, in `data/work-dates.json`; removal of false years (e.g. `BWV.1052` read as year 1052), date column in Zibaldone.
- Security: weekly backup is encrypted (new secret `BACKUP_PASSPHRASE`); `.env` files are ignored by git.
- Fixes: password reset now has a new-password form; composers with more than 1000 works load fully; daily recommendation changes at local midnight; journal details no longer print `[object Object]`; seed can be run again without erasing dates; pages open from the top.
- Discover is loaded on demand; removed unused files.
- Journal: the same work can be logged at several concerts, each with its own details and companions.
- Catalog: all 220 OpenOpus composers instead of 77; works are saved on the device and downloaded per composer or all at once.

## update_n23 (2026-12-29)

- Scheduled concerts: a future date is shown as `scheduled` instead of `attended`; the day after, the bell asks to confirm or correct it. Why: log a whole season in advance without counting concerts not yet attended.
- Import: `/import` finds concerts in pasted text, files, screenshots or photos, with a review table before saving. Everything runs on the device and nothing of the source is stored.
- Languages: English, French, Italian and Spanish, with one file per language.
- Database: accepting an invitation to a future concert saves it as scheduled (`202612290001_scheduled_concerts.sql`).
- "Heard" is now "Attended"; clearing a field of a concert now really clears it; journals with more than 1000 entries load fully.

## update_n24 (2026-12-29)

- Documentation: README brought in line with the app, with guides for translations, importer rules and publishing, and the known limits.
- `supabase/rls_test.sql` now acts as a signed-in user and stops at the first failed check. Before, it ran as administrator, which skips every policy, so it could not find a problem.

## update_n25 (2027-01-01)

- Import: when the journal already has a concert on the same day, the app asks whether to update it, replace it or keep both, one by one or for all. Why: before, a second import silently completed the saved concert, or added works next to it.
- Import: a CSV row with an exact catalog title now gives that work only. Before, titles sharing a catalog number (the Ring, `WWV 86a-d`) or listing instruments could be read as another work or dropped.

## update_n26 (2027-01-01)

- Profile: one line per work with symbols, concerts grouped by evening, and a new `Artists` tab. Why: the same work was repeated in every tab and the table did not fit a phone.
- Catalog: ballets have their own genre; missing classics, composers and contemporary dance shows with their choreographers were added (`supabase/catalog_additions.sql`).
- Concerts: choreographer, dance company, sets, costumes, lighting, and soloists by instrument.
- Requests: users can ask for missing works, grouped by composer; the creator answers in `/requests` and the bell adds the work to the right concert.
- Import: the user chooses between concerts, vinyl records, CDs and music of interest before anything is read. Why: a list of records was read as concerts without a date.
- Records: a work can have several, each with its format. "Alert" is now "Wishlist".
- Composers: pages and letters instead of one long list; one download menu instead of a button on every card.
- Upcoming evenings say how many times a work was already heard; concerts can be exported to CSV.
- Import: a concert already saved without its soloists is now asked about again when the new source has them. Before, it was taken as complete and they were lost.

## update_n27 (2027-01-01)

- Forms: places, orchestras, conductors, staging and soloists are chosen from the names already in the journal, filtered while typing; a new name is shown between quotes. Why: the same hall or artist written in two ways was counted twice.
- Mobile: the menu button of the one-line bar unfolds the header as it is at the top of the page, instead of opening a different list; scrolling folds it again.
- Composers: links to the next concerts on Bachtrack, anywhere and in up to two favorite cities chosen in the profile. Why: see where a composer is played next without searching by hand.
