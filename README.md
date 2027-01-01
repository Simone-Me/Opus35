# Opus35

Opus35 is a classical music catalog and personal listening journal.

It combines:

- A public catalog of composers and works
- Per-user tagging and notes for works
- Per-user personal notes in profile (up to 500 characters each)
- Profile and stats views built from user logs
- Scheduled concerts, confirmed from the notification bell after their day
- Import of concerts from text, files and photos, read on the device
- Concerts shared with other users, with their consent
- Interface in English, French, Italian and Spanish
- Lazy biography enrichment from Wikipedia

## Stack

- Frontend: React + Vite
- Routing: React Router
- Backend/Auth/Database: Supabase
- Charts: Recharts
- Photo reading: Tesseract.js, in the browser
- Seed source: OpenOpus API
- Lazy enrichment source: Wikipedia REST API
- Hosting: Netlify

## Update policy (required)

For each product change (UI, behavior, data model, security, migrations, or deployment):

- Update this file (`README.md`) in the same change.
- Add one new entry to `news/README_n1.md` with what changed and why.
- Wrap new texts in `t()` and add them to the three files in `src/locales/`.
- For a database change, add a file in `supabase/migrations/` and make the same change in `supabase/schema.sql`.
- Run the checks listed in "Checks" before publishing.
- Keep route behavior and feature bullets aligned with real app behavior.
- If a field or UX flow is removed, remove or adjust related documentation immediately.

## App functionality

### Route map

- `/browse`: Composers and choreographers, with search, epoch and first letter
- `/composer/:composerId`: Composer profile, biography, works, user categories
- `/zibaldone`: Flat index of all works with search/filter/sort/pagination
- `/profile`: Journal by work, evening and artist, plus notes
- `/import`: Import concerts, records or a wishlist from copied text, files or photos
- `/requests`: Works users asked to add to the catalog (only for the creator of the app)
- `/stats`: User analytics from attended concerts
- `/social`: Username, user search, shared concerts
- `/auth`: Email/password auth (login, signup, reset, signout)

Main menu labels in UI:

- `Composers`, `Zibaldone`, `Profile`, `Discover`, `Social`
- On phones the full header scrolls away and becomes a one-line bar with app name, notifications and burger menu; the menu button unfolds the full header again, until the next scroll
- Language menu: English, French, Italian, Spanish (starts in the browser language, choice kept on the device)
- Logged-in state shows `Logout` with double-click confirmation (instead of an `Auth` menu item)

### Page behavior

#### Browse

- 24 composers per page, by surname, with a row of first letters, search and a menu of epochs; `Choreographers` is in the same menu
- `Download` opens a small menu: all, choose some with checkboxes, or remove the downloads
- When nothing matches, a form asks the creator of the app to add a composer and a work

#### Composer

- Loads composer details and all works for the selected composer
- Uses `complete_name` as the main heading when available
- Work list supports search, genre filter, and pagination
- Work list includes a multi-select action filter (`Show all`, `Attended`, `Favorite`, `Record`, `Wishlist`)
- Each work row shows publication date (`TBD` when missing)
- Per-work category actions are toggled via `streamline-ultimate:music-on-off-1` icon:
  - icon click opens/closes the action controls with a smooth slide animation
  - action controls include text + icon and use hover help text
  - selected categories remain visible as chips even when controls are collapsed
- Available categories:
  - `heard` (labeled `Attended`, with details modal)
  - `favorite` (flag)
  - `record` (stored as `bought` category key, with details modal)
  - `alert` (flag)
- Includes a `Notes` tab for private per-composer notes (owner-only, max 500 chars)
- On phones, opening the note icon covers the work text so that all four actions are visible
- Concert details include a `With` field to invite other users to the concert
- Concert details include singers and soloists (voice or instrument, and name) and, in a closed section, stage director, choreographer, dance company, sets, costumes and lighting. The list of fields is in `src/lib/eveningFields.js`
- A work can have more than one record, each with its format
- Place, orchestra, conductor, staging and soloist fields list the names already in the journal (most used first, arrow or typing); a name never used before is shown between quotes as new. Logic in `src/lib/suggestions.js`
- If biography is missing, lazily invokes Edge Function to fetch Wikipedia summary
- Biography preview is intentionally short for readability
- Under the composer, links to the next concerts on Bachtrack: anywhere and in the favorite cities of the profile (2 at most, saved in the account metadata). The app only opens the link and reads nothing from Bachtrack, whose `robots.txt` refuses it. Addresses and spellings in `src/lib/bachtrack.js`
- Composer header includes a quick `here` link that jumps to footer contact for missing-artist suggestions
- Composer not-found state directs users to the footer contact area to suggest missing artists

#### Zibaldone

- Shows the works saved on the device, with a button to download the full catalog
- Includes one daily random recommendation per signed-in user
- Reuses the same recommendation until end of day (23:59)
- Avoids repeating works already recommended during the previous 365 days
- Search by work title or composer name
- Filters by epoch and genre
- Sort by title/composer/epoch/genre/date (works without a date go last)
- Pagination with configurable page size

#### Profile

- Tabs: `Works`, `Evenings`, `Artists`, `Notes`
- `Works`: one line for each work with a symbol for attended, scheduled, record, favorite and wishlist; it opens to edit or delete each entry
- `Evenings`: works of the same date and place together, with credits; upcoming ones say how often each work was already heard. Exports all concerts to a CSV that the importer can read again
- `Artists`: everybody seen live, by role, with the number of evenings and their list. Similar names are proposed as the same artist: joining them corrects the journal, "different" is remembered on the device (`src/lib/artists.js`)
- Includes personal notes in dedicated `Notes` tab:
  - Add note (max 500 chars)
  - Delete note
  - Full chronological list of saved notes

#### Scheduled concerts

- A concert dated after today is saved with `scheduled: true` and shown as `scheduled`, with the same icon as `attended`
- Once its day has passed, the bell asks whether the user went: confirm, correct the program, or remove it
- Works with the same date and place are one question; until confirmed they do not count in the stats

#### Import

- The user says first what is being added: concerts, vinyl records, CDs, or music of interest. Concerts need a date; the others go to the records or to the wishlist, one item per line or one per photo
- Sources: pasted text, `.csv`/`.tsv`/`.txt`/`.ics` files, screenshots or photos, or by hand. No links.
- Everything is read in the browser (`src/lib/importer`, plain rules matched with the catalog; Tesseract for photos). Texts, files and photos are never uploaded nor stored
- Finds date, place, orchestra, conductor, stage director, singers and works; doubts are flagged
- Review table (cards on phones): edit one concert, change a field of several, remove; only checked concerts are saved, on confirmation
- If the journal already has a concert on the same day, each one asks what to do, and is not saved until answered: update (saved details win, missing ones are added), replace, or keep both. Logic in `src/lib/concerts.js` (`getSameDayChanges`)
- Works that are not in the catalog are listed by composer, to ask for all of them at once
- CSV columns: date, place, orchestra, conductor, stage director, choreographer, set designer, costume designer, lighting designer, dance company, soloists (`Name (role), Name (role)`), format, composer, work; one row per work, rows of the same date and place become one concert. Exact catalog titles are always recognised
- Photo reader files are copied from `node_modules` to `public/ocr` before `dev` and `build` and downloaded only when a photo is read

#### Catalog requests

- Only composer and title are sent, at most 100 at a time and a limited number per day; the same work asked by more people is one request. The concert it belongs to stays on the device (`src/services/requestService.js`)
- The creator of the app sees them in the bell and in `/requests`, corrects them and adds or declines them
- The bell tells who asked; if the concert or record is known on that device, one tap adds the work to it
- The creator is the user in `public.app_admins`. Add the row by hand in the SQL editor: `insert into public.app_admins values ('<user id>');`

#### Social and notifications

- Each user has a unique public username (3-20 lowercase letters, numbers, underscore), chosen at sign-up or in `/social`
- User search matches the start of the username and exposes only id and username, never email or journal
- Inviting someone to a concert needs a `heard` entry with a date; the private comment is never shared
- The bell shows received requests and answers to sent ones, refreshed every minute while the tab is visible
- Accepting adds the concert to the recipient's journal, next to any other concert of the same work; if that date is already logged, only missing details are filled in
- A declined request cannot be sent again for the same concert; pending ones can be cancelled and accepted ones unlinked

#### Stats

- Uses only attended concerts (`heard`, not scheduled), without the dance shows listed under a choreographer
- Chart 1: top composers by listen count
- Top-composer chart uses angled x-axis labels so long names stay readable
- Tooltip styling uses dark theme colors for readability
- Chart 2: attended concerts by year with full epoch buckets (`Medieval`, `Renaissance`, `Baroque`, `Classical`, `Early Romantic`, `Late Romantic`, `Romantic`, `20th Century`, `Post-War`, `21st Century`, `Other`)
- Epoch-by-year chart includes visible legend and distinct color per epoch bucket
- Epoch tooltip shows only present values (non-zero buckets), with opaque styling for readability

#### Favicons

- Website favicon assets are served from `public/` (`favicon.ico`, PNG sizes, Apple touch icon)
- `index.html` includes favicon and `site.webmanifest` links

#### Auth

- Login with email/password
- Signup with password policy:
  - minimum 12 chars
  - at least 1 special character
  - confirm password must match
- Password reset email and new-password form (`/auth?mode=recovery`)
- Sign out

#### Runtime safety

- Global error boundary catches render/runtime crashes and shows fallback UI
- Unknown routes render a not-found page

#### Contact and suggestions

- Footer uses a classic multi-column layout (`Contact`, `Navigation`, `Sources`, `About`)
- Footer includes a bottom utility bar with quick links and copyright
- Contact section shows a plain contact sentence and direct email display with copy-to-clipboard button (no mailto in footer contact)
- Contact links use `VITE_CONTACT_EMAIL` and fallback to `contact@opus35.fr`

## Data lifecycle

### 1) Catalog ingestion (one-time or repeatable)

Script: `scripts/seed-openopus.mjs`

- Fetches all composers from OpenOpus (220)
- Upserts into `public.composers`
- For each composer, fetches all works and upserts into `public.works`
- Uses chunked upserts for large payloads
- OpenOpus provides no dates: `publication_year` comes from `data/work-dates.json`
- What OpenOpus does not have (ballets, composers, dance shows) is in `supabase/catalog_additions.sql`. Run it again after every seed or catalog load
- If a single composer work fetch fails, the script logs warning and continues

### 2) Runtime catalog reads

Service: `src/services/catalogService.js`

The catalog is kept on each device (IndexedDB, `src/lib/localStore.js`), the journal only in Supabase:

- the composer list is small and refreshed daily
- a composer's works are downloaded once, on first opening or with the download button in Browse, and kept for 30 days (`Update` on the composer page refreshes them)
- `Download all works` saves the whole catalog
- Zibaldone searches the works saved on the device, without network requests
- the daily recommendation is picked by the database among all works

### 3) User-generated data

Service: `src/services/logService.js`

- One row per `(user_id, work_id)` in `user_logs`
- Multiple categories stored in `categories text[]`
- `details.heard` is a list of concerts, so a work can be heard many times (older entries with a single object are still read)
- `details.bought` is a list of records in the same way
- Per-category metadata stored in `details jsonb` under keys like `details.heard` and `details.bought`
- Toggling/removing categories updates arrays/details and deletes row when no categories remain

### 4) Personal notes

Service: `src/services/noteService.js`

- Per-user profile notes are stored in `profile_notes`
- Max note length is 500 characters (validated in client and DB)
- Notes are listed in profile, ordered by `updated_at` descending

### 5) Lazy enrichment (biography)

Supabase Edge Function: `supabase/functions/wikipedia-enrichment/index.ts`

- Triggered by Composer page when `composer.bio` is empty
- Looks up composer in DB
- Queries Wikipedia summary endpoint using normalized `First_Last` and full-name title candidates
- Falls back to MediaWiki search API when direct summary-title resolution fails
- Updates composer row with:
  - full `bio` extract (not truncated)
  - `wikipedia_url`
  - `portrait_url` only if portrait is currently missing
- Keeps enrichment non-blocking for UI even when no summary is found

### 6) Composition dates

- OpenOpus provides no dates: `data/work-dates.json` holds the years found so far (about 4,500 of 25,195 works), by OpenOpus work id.
- Years come from Wikipedia lists and Wikidata, and are kept only when the match is certain. The other works show `TBD`.
- To add more: run the proposal script below, rebuild the file, then load it with `npm run seed`.

### 7) Dry-run proposal script for composition years

Script: `scripts/propose-wikipedia-work-dates.mjs`

- Generates a JSON report with proposed `publication_year` values.
- Reads only works where `publication_year` is currently null.
- Uses Wikipedia list pages (`List_of_compositions_by_*`) and conservative score matching.
- Dry-run only: no database writes are executed.
- Reads config from `.env`/`.env.local` when present.
- Can run with either `SUPABASE_SERVICE_ROLE_KEY` or `VITE_SUPABASE_ANON_KEY` (read-only mode).

Run:

```bash
npm run dates:propose
```

Optional:

- `npm run dates:propose -- --composer=Tchaikovsky`
- `npm run dates:propose -- --min-score=0.75`
- `npm run dates:propose -- --out=news/date-proposals-custom.json`
- `npm run dates:propose -- --url=https://... --key=...`

To rebuild `data/work-dates.json` (years by OpenOpus work id) from one or more reports plus Wikidata, keeping only strict matches and dropping works on which the two sources disagree:

```bash
node scripts/build-work-dates.mjs news/date-proposals-20260410.json news/date-proposals-20261227.json
```

### 8) Composer biography backfill utility

Script: `scripts/enrich-composer-bios.mjs`

- Fetches missing composer bios from Wikipedia summary endpoint.
- Uses title variants and search fallback for better match rates.
- Writes `bio`, `wikipedia_url`, and missing `portrait_url` into `composers`.
- Does not truncate biography text before writing.

Run:

```bash
npm run bios:enrich
```

Optional:

- `npm run bios:enrich -- --composer=Tchaikovsky`
- `npm run bios:enrich -- --limit=20`

## Database storage model

Schema: `supabase/schema.sql`

### `public.composers`

- Source of truth for composer metadata
- `role` is `composer` or `choreographer`; `works_updated_at` tells devices that their copy is old
- Key fields: `openopus_id` (empty for our additions), `name`, `complete_name`, `epoch`, `birth`, `death`, `bio`, `wikipedia_url`, `portrait_url`

### `public.works`

- Works linked to composers via `composer_id`
- Key fields: `openopus_id`, `title`, `genre`, `publication_year`, `popularity`

### `public.profiles`

- 1:1 with `auth.users`
- Created automatically by trigger `handle_new_user()`
- Key fields: `display_name`, `username` (unique), `created_at`, `updated_at`

### `public.user_logs`

- Per-user tracking of works
- Unique key: `(user_id, work_id)`
- `categories text[]` with allowed values enforced by CHECK constraint:
  - `heard`, `favorite`, `bought`, `alert`
- `details jsonb` for category-specific payloads. Each item of the `details.heard` list has `id`, `date`, `place`, `orchestra`, `conductor`, `stageDirector`, `choreographer`, `company`, `setDesigner`, `costumeDesigner`, `lightingDesigner`, `vocals` (`role`, `name`), `comment`, and `scheduled: true` until a future concert is confirmed
- `updated_at` maintained by trigger

### `public.profile_notes`

- Per-user personal notes shown in Profile
- Key fields: `user_id`, `note`, `created_at`, `updated_at`
- DB constraint enforces note length from 1 to 500 characters

### `public.composer_notes`

- One private note per `(user_id, composer_id)`
- Key fields: `user_id`, `composer_id`, `note`, `created_at`, `updated_at`
- DB constraint enforces note length from 1 to 500 characters

### `public.daily_recommendations`

- Stores one generated recommendation per `(user_id, recommendation_date)`
- Key fields: `user_id`, `work_id`, `recommendation_date`, `created_at`
- Used by Zibaldone daily random recommendation and 365-day non-repeat behavior

### `public.concert_invitations`

- One row per pair of users, work and concert date, with status `pending`, `accepted` or `declined`
- No direct client access: only through `search_users`, `invite_to_concert`, `get_my_invitations`, `respond_to_invitation`, `mark_invitation_answers_seen`, `remove_invitation`

### `public.catalog_requests`, `public.catalog_request_users`, `public.app_admins`

- Works asked for, who asked, and who can answer
- No direct client access: only through `request_catalog_works`, `get_catalog_notices`, `mark_catalog_answer_seen` and, for the creator of the app, `get_open_catalog_requests` and `resolve_catalog_request`

### Indexing and search

- GIN index for full-text title search on `works` (`to_tsvector('simple', title)`)
- GIN index on `user_logs.categories`
- Additional btree indexes for common joins/filters

## Missing data and failure behavior

### Missing Supabase credentials

When `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing:

- App shell shows environment warning banner
- Catalog services return empty data (`[]` or `null`)
- Browse shows zero composers
- Composer page shows setup hint instead of attempting DB calls
- Auth actions are disabled and warning is shown

### Missing catalog fields

UI fallbacks:

- Missing composer epoch: `Unknown period` / `Unknown epoch`
- Missing portrait: `No portrait` placeholder
- Missing work genre: `Unknown`
- Missing composer link in Zibaldone: shows `n/a` instead of button

### Missing biography

- Composer page displays: `No biography yet. Visit again to trigger lazy enrichment.`
- Enrichment is attempted once per page load when `bio` is empty
- If function cannot enrich (for example no Wikipedia summary), composer remains unchanged and UI keeps fallback text
- Successful enrichment stores and shows a short biography preview

### Edge Function failures

If enrichment call fails (network, deploy, auth mode mismatch, missing env vars), the page keeps working and shows a low-noise informational message in biography section instead of a blocking red error alert.

Example visible message:

- `Biography enrichment is temporarily unavailable. You can continue browsing works.`

### Auth-dependent pages

- Profile, Import, Social and Stats require signed-in user context
- Without sign-in, pages render guidance instead of private data

## Security model (RLS)

Defined in `supabase/schema.sql`. To verify it, run `supabase/rls_test.sql` in the Supabase SQL editor after any change to tables, policies or functions: it stops at the first failed check and undoes its test data.

- Public read access: `composers`, `works`
- Owner-only access: `user_logs`, `profile_notes` (select/insert/update/delete), `profiles` (no delete)
- Owner-only access: `composer_notes`, `daily_recommendations` (select/insert/update/delete as needed)
- `concert_invitations`, `catalog_requests`, `catalog_request_users` and `app_admins` have no direct access: only functions that check the signed-in user
- Insert/update checks enforce `auth.uid()` ownership

## Setup and run

### 1) Install

```bash
npm install
```

### 2) Configure environment

Create `.env` from `.env.example` and set real values.

Required frontend/runtime values:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Required values for seed and Edge Function deployment/runtime:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

### 3) Initialize database

Run `supabase/schema.sql` in Supabase SQL editor.

If upgrading from an earlier phase, run:

- `supabase/migrations/20260407_phase3_phase4.sql`
- `supabase/migrations/20260409_profile_notes.sql`
- `supabase/migrations/202604100001_composer_notes_daily_recommendations.sql`
- `supabase/migrations/202612270001_social.sql`
- `supabase/migrations/202612290001_scheduled_concerts.sql`
- `supabase/migrations/202701010001_ballets_and_requests.sql`
- `supabase/load_catalog.sql` (composers, works and dates, loaded by the database itself)

Then, in both cases, run `supabase/catalog_additions.sql` after the catalog is loaded.

For password reset, add `<site-url>/auth?mode=recovery` to Supabase → Authentication → URL Configuration → Redirect URLs.

### 4) Seed catalog

```bash
npm run seed
```

Then run `supabase/catalog_additions.sql` in the SQL editor.

### 5) Deploy enrichment function

```bash
supabase functions deploy wikipedia-enrichment --no-verify-jwt
```

If you deploy without `--no-verify-jwt`, ensure invocation/auth policy matches your frontend user flow.

### 6) Start frontend

```bash
npm run dev
```

## Build and deployment

### Local build

```bash
npm run build
```

### Checks

- `npm run lint`
- `npm test`: concert importer and scheduled concerts
- `npm run i18n:check`: every text of the app is in all language files
- `npm audit`: known security problems in the libraries (`npm audit fix` applies compatible updates)

### Translations

The English text is the key: `t("Save")`. Other languages are in `src/locales/{fr,it,es}.json`. Titles of works and biographies are not translated.

- New text: write `t("My text")` (`tRich` with elements inside, `msg` for texts defined outside a component), add it to each file, run `npm run i18n:check`.
- New language: copy a file of `src/locales/`, translate it, add it to `src/lib/i18n.js` (`LANGUAGES` and the file loaders) and to `LANGUAGES` in `scripts/check-translations.mjs`.

### Improving the importer

- Hall, orchestra and role words: `src/lib/importer/fields.js`; other names of composers and works: `aliases.js`; date formats: `dates.js`.
- When a program is read badly, add its text as a test in `tests/importer.test.mjs`, then fix the rule. `tests/catalog.json` is a small part of the catalog used only by the tests.
- New photo language: add the `@tesseract.js-data/<code>` package, then the code in `scripts/copy-ocr-assets.mjs` and in `src/pages/ImportPage.jsx`.

### Publishing

1. Run the checks and the build.
2. Apply new files of `supabase/migrations/` to the live database, before the app that needs them.
3. Merge into `main`: Netlify builds and publishes the site.

### Netlify

Configured in `netlify.toml`:

- build command: `npm run build`
- publish dir: `dist`
- SPA redirect: `/* -> /index.html`

Set Netlify env vars:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

### GitHub Actions: Supabase keep-alive and backup

Two scheduled workflows keep the Supabase Free-tier project alive and back up its data, since Supabase Free pauses projects after a week of inactivity and does not retain any backups itself.

- `.github/workflows/keepalive.yml`: pings the project's REST endpoint every night at 02:00 UTC (also runnable manually via `workflow_dispatch`).
- `.github/workflows/backup.yml`: dumps the full database every Sunday at 03:11 UTC and uploads it, encrypted, as a workflow artifact (30-day retention, also runnable manually via `workflow_dispatch`).

Required GitHub repo configuration (Settings → Secrets and variables → Actions):

Variables tab (same names as used elsewhere in this project, see `.env.example`):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Secrets tab:

- `BACKUP_PASSPHRASE`: long random passphrase that encrypts the backup (artifacts of a public repository can be downloaded by any GitHub user). The backup fails without it. Restore with `gpg --decrypt <file>.sql.gz.gpg | gunzip > backup.sql`.
- `SUPABASE_DB_URL`: connection pooler string (Session or Transaction pooler, not the direct `db.<ref>.supabase.co` host, which is IPv6-only and unreachable from GitHub-hosted runners), found in Supabase dashboard → Project Settings → Database → Connection string. Format:

  ```text
  postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres
  ```

## Known limits

- The bell works while the app is open: there are no phone notifications.
- PDF and Excel files cannot be imported: copy their text, or export to CSV.
- The importer works by rules. It was tested on sample texts and images, so unusual layouts may need correction in the review list.
- The review list is lost when the page is closed or the language is changed before saving.

## Key folders

```text
data/              work dates by OpenOpus id
news/              change notes and date reports
public/            icons; ocr/ is generated, not in git
src/
	components/      UI shell, modals, bell, pickers
	hooks/           header, social, scheduled concerts and suggested names
	lib/             shared logic, Supabase client, translations
	lib/importer/    finds concerts in a text
	locales/         texts in French, Italian, Spanish
	pages/           route pages
	services/        data access and mutation logic
supabase/
	schema.sql       full schema + RLS + triggers + functions
	load_catalog.sql loads the catalog from inside the database
	catalog_additions.sql ballets, composers and dance shows missing in OpenOpus
	migrations/      incremental schema changes
	rls_test.sql     privacy checks
	functions/
		wikipedia-enrichment/
scripts/           catalog seed, dates, biographies, translations check, photo reader files
tests/             importer, scheduled concerts and artists
```
