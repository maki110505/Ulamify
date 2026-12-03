# Ulamify

## Keeping secrets out of GitHub

Keep database passwords and the session secret in `server/.env`. Local `.env*` files are ignored; `.env.example` files contain only shareable placeholders. Never put secrets in `VITE_` variables, React code, or `client/public`: browser assets are public. The API URL and route names are public by design; authorization is enforced on the server.

Private key files, local MySQL credential files, `backups/` and `dumps/` directories, and compressed SQL exports are also ignored. Keep real database exports in those directories rather than alongside the shareable schema and seed scripts. Ignore rules do not remove files already tracked by Git. If credentials are ever committed or published, rotate them and review Git history before pushing more changes.

Before committing, run `git status` and `git diff --cached --name-only`. Shareable schema, migrations and sample seed data should remain tracked; private environment files and real account/database backups should not appear. GitHub saves committed code, so retain a separate private backup of `.env` and your MySQL data.

**Sahog mo, ulam mo.** A JavaScript React + Tailwind CSS client and Node.js + Express server. The UI follows the [Ulamify Figma design](https://www.figma.com/design/YHRTC3rS446wP0nXbPP3N4?node-id=7-59).

## Run locally

Install Node.js **22.12 or newer**, then open a terminal in `C:\ulamify`:

```powershell
npm.cmd install
npm.cmd run mail:setup -w server
npm.cmd run dev
```

- Client: http://127.0.0.1:5173
- API health: http://127.0.0.1:5000/api/health
- Local email inbox: http://127.0.0.1:8025
- Stop the development processes with **Ctrl+C**. Express restarts through **nodemon**; Vite updates React and Tailwind as you edit.

You can also run them in separate terminals:

```powershell
npm.cmd run dev:client
npm.cmd run dev:server
```

Set the MySQL credentials and a unique `SESSION_SECRET` in `server/.env` using `server/.env.example`. Import `server/database/schema.sql` and `seed.sql` as the schema administrator, then run `npm.cmd run db:check -w server`. Client requests use Vite’s `/api` proxy. If changing the API port, set `API_PROXY_TARGET` for Vite to match.

The existing workspace has completed its TiDB Cloud cutover; **do not reimport schema/seed or migrate the same data again**. Its private `server/.env` now selects TiDB with TLS and a restricted database app account. Start development with the same command above. `npm.cmd run db:check -w server` verifies the active cloud account; `/api/health` includes `provider: "tidb"` and `database: "connected"`. The separate private administrator file is for reviewed migrations, not app startup. Local MySQL root-prompt migration commands refuse to run against TiDB. See [migration status, verification and private backup details](testing/tidb-migration.md). New checkouts must supply their own private database configuration.

## Filipino and English support

Use **Language / Wika** in the public navigation menu or admin header. The preference survives refreshes. It changes interface text, document language, page titles and display formatting while keeping accounts, pantry/filter state, drafts and cooking timers intact.

The recipe editor supports author-written English/Filipino translations, an explicit original language, translation previews and draft storage. Readers can open the original. A changed original marks its translation for review; missing or outdated translations fall back clearly. Ingredient labels change for display while canonical names, quantities, aliases and matching stay intact.

Existing local databases need the additive migration once: npm.cmd run db:translations -w server. It was already applied to this local database. New checkouts must apply it if the table is missing. Existing databases can add the localized display-name aliases with npm.cmd run db:ingredient-labels -w server; fresh seed imports include them.

See [the phase 10 review](testing/upgrade-10-review.md) for behavior, verification and the manual Filipino wording/screen-reader checklist. Automated checks are not a claim of full WCAG conformance.

## Paginated recipe discovery and loading

New member signups now receive an optional five-screen cooking setup: goals, recipe budget/time, preferred categories, ingredients and review. MySQL stores private drafts separately from applied preferences. Completed choices personalize Find immediately; existing accounts are not automatically enrolled. Unfinished users can continue later, and members can edit Cooking preferences from their menu or own profile. Completing or skipping prevents automatic replay. See [the onboarding review](testing/onboarding-review.md) for persistence, behavior and tests. New databases need `npm.cmd run db:preferences -w server`; this local database has already been migrated and verified.

On phone-sized screens (767 CSS pixels or narrower), Find, Browse, Community, Saved and Shopping List are available in a persistent bottom bar. Menu keeps language, account, sharing and applicable moderation controls. The bar reserves its measured height, including wrapped labels and phone safe-area padding, and is hidden when printing. Tablet/desktop navigation and the separate admin desk retain their existing navigation.

Browse, Find, Home, Saved, My Recipes and profiles now use `GET /api/recipe-summaries`. It returns `{items, page, pageSize, total, totalPages}` inside the usual API envelope. Filters, matching, search and sorting run on the complete eligible database collection before pagination. Pages default to 12 recipes, with a maximum of 48. Full recipes load when opening a detail/preview or requesting ingredient quantities. Private scopes and saved collections require the member session. Favorite button state uses the authenticated `/api/favorite-ids` endpoint.

Editor and admin code, along with several secondary routes, load separately from the initial visitor bundle. Express injects a responsive hero preload into the built home HTML and caches hashed assets. Home considers the latest eight recipes, including its low-cost feature selection. A separately hosted static frontend needs equivalent preload integration at deployment.

For existing imported translation records, run `npm.cmd run db:summary-cache -w server` once before using summary translation search. It marks already-outdated translations for review without changing recipe text. This has already been run on the local database. Run it again after direct SQL edits or legacy imports; normal recipe edits invalidate stale translations transactionally.

See [the Phase 11 review](testing/upgrade-11-review.md) for measured results, verification commands and the remaining human accessibility checks. Automated checks do not establish full WCAG conformance.

## Structure

```text
client/
  public/images/       Exact recipe photos exported from Figma
  src/
    components/        Shared controls, navigation, pantry input, recipe rows
    context/           Current account, favorites and pantry state
    hooks/             Abortable API resource loading
    lib/               API client and formatting
    pages/             Responsive routes and forms
    styles.css         Tailwind import, @theme tokens and component layers
  e2e/                 Browser flow tests
  vite.config.js       React, Tailwind and API proxy
server/
  src/
    data/              MySQL repository and explicit memory fixtures for unit tests
    db/                MySQL connection pool
    middleware/        Safe JSON error responses
    routes/            Express API, validation, authentication and ownership
    services/          Ingredient aliases and matching
    app.js             Express app factory, security headers and sessions
    index.js           Environment loading and HTTP listener
  test/                API and matching tests
  nodemon.json         Development reload settings
```

The existing `design/` directory contains Figma reference notes. Application code lives in `client/` and `server/`.

## What works

- Responsive homepage, ingredient finder, recipe journal, recipe details and guided cooking.
- Ingredient aliases (such as `bawang` → `garlic`), deduplication, match percentages and missing ingredients.
- Budget/time filters, text search and sorting.
- Registration, login/logout, HttpOnly session cookies and server-side ownership checks.
- Create, preview, edit and delete your own recipes; browser-local drafts.
- Recipe category selection, transactionally saved ingredients and ordered steps, and admin deletion through the API. Only the author can edit.
- Saved recipes, public cook profiles, reviews, reports and community activity.
- One 1–5-star review per cook per recipe, author editing/deletion, and admin review deletion. Cooks review dishes shared by other people. Trusted requires at least five reviews and an unrounded average of 4.0 or higher. Changing or deleting a review immediately affects the computed summary.
- Five bundled recipe photographs, with attribution at `/credits`.

Create your own account at `/register`. The sample cooks have **no demo login credentials**. To see a complete ingredient match, open the finder and choose **Try an example pantry**.

## Database storage and remaining work

Accounts, recipes, ingredients, reviews, reports, favorites and login sessions now use MySQL and survive restarts. Login sessions expire eight hours after sign-in. Pantry selections and explicitly saved drafts remain in browser storage.

The live repository is `server/src/data/mysql-store.js`. The original memory repository is used only when explicitly injected by unit tests. Members can upload recipe photos, replace or remove them, and publish without a photo. Processed image variants are stored in MySQL. Fifteen seed recipes have categories, prices, cooking times and instructions. The ten additional dishes use the app icon as a temporary photo fallback. Ratings come from individual reviews.

The finder loads autocomplete suggestions, aliases and categories from MySQL. It filters by total recipe cost, cooking minutes and category. Best-match ranking compares percentages first, then the unrounded average rating. Matching uses distinct canonical ingredient names and checks names rather than quantities.

Search activity is recorded after a nonempty pantry settles for 600 milliseconds with successful results. Each event gets a UUID. Repeated requests for that event cannot increase its count, including concurrent retries. Sorting, filters and result refreshes reuse the event. A new pantry selection or reopening the finder starts a new event. Empty pantries create no event. An unknown-only pantry records a search with no recognized ingredient entries. Anonymous searches are supported. The dashboard counts events and canonical ingredient occurrences independently.

Phase 7 adds `GET /api/ingredients/aliases`, `GET /api/categories`, and `POST /api/searches` with JSON `{id, ingredients}`. Existing `GET /api/recipes` accepts `category` alongside `ingredients`, `maxCost`, `maxTime` and `sort`. Search writes use origin validation, rate limits, input limits and parameterized queries.

Phase 8 adds `PUT /api/reviews/:id` with `{rating,text}` and `DELETE /api/reviews/:id`. Create reviews with `POST /api/recipes/:id/reviews`. Duplicate reviews return 409, invalid ratings return 400, and unauthorized changes return 403. The recipe screen now renders stored reviews, including edit and delete controls for eligible users. Ratings display to one decimal, so a displayed 4.0 can represent a true average below 4.0 and therefore lack Trusted.

Phase 9 provides `/admin` with paginated report history and searchable accounts. Members can report recipes and reviews. Admins can dismiss reports or remove the reported content while retaining the original excerpt, moderator, note and resolution time. Repeating the same decision is safe. Conflicting decisions return 409. Reporter identities are visible only in the administrator queue.

Create a registered account, then grant it administrator access locally with `npm.cmd run admin:grant -w server -- your_username`. Sign in to the Moderation Desk at `/admin/login`. The desk has its own HttpOnly session cookie scoped to `/api/admin`. A member and an administrator can use separate tabs on the same host and sign out independently.

Existing databases need `npm.cmd run db:moderation -w server` once. The migration imports previous report decisions and creates storage for new decisions, including bans and unbans. Fresh installations include the table in schema.sql. Previous ban reasons and dates were never recorded.

Desk authentication uses `POST /api/admin/login`, `GET /api/admin/me` and `POST /api/admin/logout`. Protected reads include `GET /api/admin/overview`, `GET /api/admin/reports?status=open&page=1`, `GET /api/admin/users?q=&page=1` and `GET /api/admin/history?page=1` with optional `userId`. Resolve a report with `PATCH /api/admin/reports/:id` and `{decision:"dismiss"|"remove",note}`. Change an account's status with `PATCH /api/admin/users/:id/ban` and `{isBanned:true|false,reason}`. Bans revoke all sessions for the affected account. An administrator cannot ban their own account.

Profiles expose public details and recipes. Members can edit their display name, location and bio through their own profile or `PATCH /api/users/me`. Favorites belong to the signed-in account and are absent from public profiles. `POST /api/reviews/:id/reports` accepts the same reason/details body as recipe reports.

Phase 10 computes the public dashboard in SQL through `server/src/data/dashboard.js`, using one REPEATABLE READ snapshot for totals, rankings and recipe details. Top rated requires five ratings and sorts by average, count, then ID. Recently shared sorts by creation date and ID. Ingredient trends count canonical ingredient occurrences across all search events. Cook profiles includes seeded authors and locally created test accounts.

`GET /api/dashboard?maxCost=150&maxTime=30` retains the existing totals, topRated, recent and ingredients fields, and adds picks (up to six recipes) and filters. Cost and time limits apply to picks. Totals, trends and the other lists cover all data. Omitting a limit removes that restriction. The Community page initially uses ₱150 and 30 minutes, stores applied limits in the URL, and shows an empty state when no recipes qualify. Dashboard reads do not record searches. The worked SQL is in `server/database/queries.sql`.

## Frontend integration

Phase 11 renders recipe titles, descriptions, authors, prices, times, ratings and links from API responses. The home hero uses a recent photographed recipe, and the feature selects a low-cost photographed dish. If photographs are unavailable it can select another recipe and use the existing image fallback. Community favorites in Browse requires at least five ratings.

| Client file | API connections |
| --- | --- |
| `client/src/pages/Home.jsx` | `GET /recipes?sort=recent`, `GET /ingredients` |
| `client/src/pages/Browse.jsx` | `GET /recipes` with collection and text filters |
| `client/src/pages/Find.jsx` | `GET /recipes`, `GET /categories`, `POST /searches` |
| `client/src/components/PantryInput.jsx` | `GET /ingredients?q=...` |
| `client/src/pages/Recipe.jsx`, `Cooking.jsx` | `GET /recipes/:id` |
| `client/src/components/RecipeReviews.jsx` | Create, update and delete review endpoints |
| `client/src/components/ReportButton.jsx` | Recipe and review report endpoints |
| `client/src/pages/Editor.jsx` | Recipe create/update/detail endpoints and `GET /categories` |
| `client/src/pages/Account.jsx`, `context/AppContext.jsx` | Auth endpoints, profile updates and private favorites |
| `client/src/pages/Personal.jsx` | Own recipes, public profiles, favorites and dashboard endpoints |
| `client/src/pages/Admin.jsx` | Protected report decisions and account moderation endpoints |

All paths above use the `/api` prefix through `client/src/lib/api.js`. Requests include the HttpOnly cookie. Protected 401 responses trigger a fresh session check, and returning focus to the window refreshes account state. Favorites have separate loading/errors, and a confirmed save updates the local collection without a second mutation. Older requests cannot replace newer resource or account state.

Pantry selections and explicitly saved drafts use browser localStorage. Draft loading validates older shapes and restores saved edits after verifying recipe ownership with the server. The photo editor accepts JPEG, PNG or WebP uploads, optional descriptions and photo-free publishing. Legacy bundled image keys are preserved. API-driven sections provide loading, retry and empty states, with browser regression coverage in `client/e2e/integration.spec.js`.

For an existing Phase 4 database, run `npm.cmd run db:sessions -w server` and enter the MySQL administrator password to add the session table. Existing recipes and accounts are preserved. New installations get this table from schema.sql. Signup now requires a unique username of 3–30 letters, digits, underscores or hyphens. Existing accounts can continue using email and password.

Keep the same `SESSION_SECRET` across restarts, with at least 32 characters. Changing it invalidates existing cookies. Production validates a public HTTPS origin, a single trusted reverse proxy, verified database TLS and real email delivery. Render can serve both React and Express at one public origin. Follow [the deployment guide](testing/deployment.md); local preparation is complete, while public hosting checks remain pending. Secrets belong in ignored environment files or the host's private settings.

## Verify

```powershell
npm.cmd test
npm.cmd run test:api
npm.cmd run build
npm.cmd run test:e2e
```

The browser tests build the client and use installed Microsoft Edge. Set `E2E_BROWSER=chrome` to use installed Chrome instead. Playwright starts and stops an isolated local Express server on port 5317 for the checks.

Phase 12 saves a dated, verified test-case table in [testing/test-report.md](testing/test-report.md) and [testing/test-cases.csv](testing/test-cases.csv). Captured API TAP and browser JSON results are under testing/results. The verified run passed 14 API/unit/database tests and 20 browser executions. There are 43 automated case rows and four optional participant tasks marked Not performed. These counts describe the saved run.

Use `npm.cmd run test:api` to enable all MySQL tests. The ordinary test command skips the database cases unless RUN_MYSQL_TESTS is set. Browser results are written to test-results/browser-results.json on each run. Current tests remove their fixture accounts and content. Pantry-flow search events remain as local analytics activity. Failed browser tests retain traces in test-results.

To inspect the built client locally, run `npm.cmd run build` followed by `npm.cmd start` and open http://127.0.0.1:5000. This reads the configured MySQL database. Browser tests also use that database. The opt-in MySQL API test removes only its own test account, recipe and report.

Tailwind uses the [official Vite integration](https://tailwindcss.com/docs/installation/using-vite) and CSS-first `@theme` configuration. Shared classes use Tailwind’s `@apply` inside component layers; responsive utilities and theme colors remain available directly in JSX.

## Recipe photo uploads

Run npm.cmd run db:media -w server once for an existing database, using the private MySQL administrator prompt. Fresh databases include the media tables and recipe fields in schema.sql.

Photos are stored in MySQL with responsive WebP/JPEG variants. Include media_assets and media_variants in database backups. Run npm.cmd run media:prune -w server to delete unreferenced uploads older than seven days. Schedule maintenance during deployment. Run npm.cmd run media:optimize -w server after replacing a bundled source image.

See [the phase 6 review](testing/upgrade-6-review.md) for upload limits, access controls, verification and storage tradeoffs.

## Cooking companion

Cooking mode includes three text sizes, Previous/Next navigation, ingredient quantities and a timer. Authors can select ingredients for each method step and supply optional partial quantities in the editor. Older recipes show the complete ingredient list.

For an existing database, run `npm.cmd run db:cooking -w server` and enter the MySQL root password privately. Fresh installations include the table in `schema.sql`.

The timer runs between steps, but resets when cooking mode is left, the page reloads, or the tab/browser closes. Background alerts may be delayed. See [the phase 7 review](testing/upgrade-7-review.md) for verification, commands and remaining manual accessibility checks.


## Private saved-recipe collections

Members can create, rename and delete private collections from Saved. Use Organize on a saved recipe to choose one or more collections. Clearing memberships leaves the recipe saved; deleting a collection preserves its favorites; removing a favorite removes its collection memberships. Collections are stored in MySQL and are separate from Browse discovery collections.

For an existing database, run `npm.cmd run db:collections -w server` and enter the root password privately. Fresh installations include the tables in `schema.sql`. See [the phase 8 review](testing/upgrade-8-review.md) for endpoints, limits, testing and troubleshooting.


## Signup confirmation and password-reset email

New accounts receive a **Confirm email** link and remain signed out until it is confirmed. The link opens a simple page with a confirmation button, then continues to the existing five-step setup. Forgot password sends a **six-digit reset code**, for members and admins. Confirmation links last 30 minutes; reset codes last 10 minutes and allow at most five incorrect attempts. Resets invalidate existing sessions. Existing accounts retain access without being falsely marked as newly verified.

The active workspace uses the Brevo HTTPS API with a verified sender. Private credentials are in ignored `server/.env.email` and activated into ignored `server/.env`; `npm.cmd run mail:use -w server` applies saved mail settings after validation and a private backup. Restart development afterward. `npm.cmd run mail:check -w server` sends one real test to the configured sender. It has already been accepted by Brevo and confirmed in Inbox. Keep `PUBLIC_APP_URL` equal to the actual website origin. During localhost testing, open the confirmation email on the same computer; deployment will supply a public HTTPS origin that works on other devices.

The additive `server/database/email-auth.sql` migration is already applied to TiDB. `npm.cmd run db:email-auth -w server` uses the separate migration administrator and is idempotent. Fresh schemas include it. For isolated local mail tests, use `MAIL_MODE=local` and [Mailpit](http://127.0.0.1:8025). Playwright forces local capture so fake test accounts are never sent to real inboxes. The older reset-link behavior in the historical phase 9 report has been superseded; see [the email-auth review](testing/email-auth-review.md) for current routes, security checks, limits and remaining deployment work.

The private meal calendar is available at `/calendar` through Menu, My kitchen, Saved and recipe scheduling buttons. It supports week/month views, saved or personalized picks, move/swap/replace and remove with undo. New databases need the additive `npm.cmd run db:meal-plans -w server` migration; this local table has already been applied and verified. See [meal-calendar-review.md](testing/meal-calendar-review.md) for behavior, private API and tests.
