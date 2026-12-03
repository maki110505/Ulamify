# Ulamify project handoff

**Tagline:** Sahog mo, ulam mo.  
**Purpose:** A Filipino recipe sharing website that helps people cook with ingredients they already have.

This document summarizes the current project, how to run it, key technical decisions, and pending work. The existing [README.md](README.md) contains detailed setup and testing instructions.

## Summary

Ulamify is a React recipe platform for finding Filipino dishes by pantry ingredients and sharing recipes. Visitors can browse and search recipes, compare ingredient matches, and follow cooking steps. Members can publish and manage recipes, save favorites, rate and review recipes, and report content. Admins use a dedicated Moderation Desk.

**TiDB migration checkpoint:** The local snapshot was imported into TiDB Cloud: 22 tables and 809 retained records at cutover, verified by per-table checksums. The later email-auth migration adds two tables and verification fields. Normal app settings use a separate restricted cloud account with verified TLS and only SELECT/INSERT/UPDATE/DELETE on `ulamify`. Authenticated persistence, favorites/private collections and calendar concurrency passed cloud tests. API health reports `provider: "tidb"`. Local MySQL and private pre-cutover settings were preserved. Start normally with `npm.cmd run dev`; new data goes to TiDB. See [tidb-migration.md](testing/tidb-migration.md).

**Email authentication:** Brevo HTTPS delivery is configured and activated. A real test email reached the owner's Inbox. New signup sends a Confirm email link; pending users cannot sign in until confirmation. Forgot password sends a six-digit reset code, for both members and admins, and resets invalidate existing sessions. Existing accounts retain access. Desktop/mobile checks and security coverage are recorded in [email-auth-review.md](testing/email-auth-review.md). Public deployment remains pending. Credentials and live exports stay ignored by Git.

The interface follows the project’s Figma design, using a warm paper background, forest green, calamansi accents, Fraunces and DM Sans typography, and bundled recipe photographs.

## Implemented features

### Public and member site

- Responsive home, Find, Browse, recipe detail, guided cooking, Community, favorites, profiles, login, and registration.
- Ingredient aliases such as bawang and garlic, duplicate removal, match percentages, and missing-ingredient lists.
- Browse search filters the list as the visitor types. Selecting a result opens its preview, then the full recipe.
- Recipe filters for category, cost, cooking time, rating, and recency.
- Member registration and login, profile editing, favorites, and own-recipe management.
- New registrations have an optional five-screen cooking setup: goals, whole-recipe budget/time, categories, ingredients, and review. Private MySQL drafts support resuming later. Completing setup personalizes Find immediately; completed or skipped setup does not reopen on login. Existing members can use Cooking preferences from their menu or profile. See [onboarding-review.md](testing/onboarding-review.md) for behavior, migration, and verification.
- Recipe create, edit, and delete with ownership checks. Saving a recipe with ingredients and steps uses a database transaction. Recipe drafts are saved in browser storage.
- Reviews with one review per cook per recipe. Authors can edit or delete their own reviews.
- The Trusted badge requires five reviews and an unrounded average of at least 4.0.
- Reports for recipes and reviews.
- Dashboard for recent and top rated recipes, popular searched ingredients, and budget/time-limited picks.
- Private meal calendar at `/calendar`: week/month navigation, daily meal slots, scheduling from recipes, saved or personalized recipe picks, atomic moves/swaps/replacements, and remove with undo. MySQL stores plans; costs are whole-recipe estimates. See [meal-calendar-review.md](testing/meal-calendar-review.md) for setup, behavior and verification. Physical-device and native screen-reader checks remain pending.

### Admin Moderation Desk

- Centered administrator sign-in at /admin/login and a dedicated interface at /admin.
- Overview, Reports, Accounts, and History sections with forest-green navigation.
- Overview displays open reports, the age of the oldest open report, the next reports, and the latest decision.
- Selecting a report opens evidence beside the report list, with the reported content, reason, reporter explanation, and related recipe.
- Admins can dismiss reports, remove reported content, and ban or unban accounts with a recorded reason.
- Admin and member sessions use separate HTTP-only cookies, so different accounts can stay signed in to separate tabs in the same browser.
- Decision history records report decisions and account bans/unbans. The moderation migration imports existing report decisions. Previous versions did not record ban history.
- Server routes enforce admin permissions. An admin cannot ban their own account.

### Data and limits

- MySQL stores accounts, recipes, normalized ingredients and aliases, recipe ingredients, ordered steps, reviews, favorites, reports, search logs, sessions, and moderation decisions.
- The seed contains 15 Filipino recipes with ingredients, estimated cost, cooking time, categories, and instructions. Some added recipes use a temporary app-icon image fallback.
- Attribution-only sample cooks have no login credentials.
- Pantry selections and recipe drafts use browser local storage. Search activity is stored in MySQL.
- Saved cooking preferences and unfinished setup progress use the private `user_preferences` table. The account-tagged working pantry remains a browser convenience; it is cleared on logout. Run `npm.cmd run db:preferences -w server` on a new database after applying the base schema and other migrations.
- Recipe photos support authenticated uploads and existing bundled images. Processed uploads persist in MySQL and responsive variants are delivered to the client.

## Technology and folder structure

| Area | Stack |
|---|---|
| Client | React, Vite, Tailwind CSS, React Router |
| Server | Node.js, Express, nodemon for development |
| Database | MySQL 8, InnoDB, utf8mb4_unicode_ci |
| Authentication | bcrypt, Express sessions, HttpOnly cookies, MySQL session store |
| Tests | Node test runner, MySQL API tests, Playwright browser tests |

- client/src/components contains navigation, forms, recipe and report controls.
- client/src/context contains account, pantry, and saved-recipe state.
- client/src/pages contains the visitor, member, and admin pages.
- client/src/styles.css contains Tailwind theme tokens and responsive styling.
- client/e2e contains Playwright tests.
- server/database contains schema, seed data, queries, and migrations.
- server/src/data contains MySQL repositories, dashboard, and moderation logic.
- server/src/db contains the MySQL pool and session store.
- server/src/routes contains API endpoints and validation.
- server/src/services contains ingredient matching.
- server/test contains unit and opt-in MySQL tests.
- testing contains the Phase 12 report and captured results.
- design contains Figma project notes.

## Run locally

In PowerShell:

    cd C:\ulamify
    npm.cmd install
    npm.cmd run mail:setup -w server
    npm.cmd run dev

Local addresses:

- Client: http://127.0.0.1:5173
- API health: http://127.0.0.1:5000/api/health
- Admin desk: http://127.0.0.1:5173/admin
- Admin sign-in: http://127.0.0.1:5173/admin/login
- Local test-email inbox: http://127.0.0.1:8025 (used only with MAIL_MODE=local; the normal app now sends via Brevo)

Set database credentials and a unique SESSION_SECRET in server/.env. Git ignores this private file. Use npm.cmd in PowerShell because the execution policy blocks npm.ps1. Follow README.md for database setup and granting a registered account admin access.

## Main API groups

All endpoints are under /api.

| Group | Endpoints |
|---|---|
| Public data | GET /health, /recipes, /recipes/:id, /ingredients, /ingredients/aliases, /categories, /dashboard, /users/:id |
| Member accounts | POST /auth/register, /auth/login, /auth/logout; GET /auth/me |
| Email confirmation and recovery | POST /auth/resend-confirmation, /auth/confirm-email; POST /auth/forgot-password, /auth/reset-password and corresponding /admin recovery routes |
| Recipes and profiles | GET /my/recipes; POST /recipes; PUT or DELETE /recipes/:id; PATCH /users/me |
| Favorites and reviews | GET /favorites; POST or DELETE /favorites/:id; POST /recipes/:id/reviews; PUT or DELETE /reviews/:id |
| Reports and searches | POST /recipes/:id/reports; POST /reviews/:id/reports; POST /searches |
| Admin session | POST /admin/login, /admin/logout; GET /admin/me |
| Admin moderation | GET /admin/overview, /admin/reports, /admin/users, /admin/history; PATCH /admin/reports/:id and /admin/users/:id/ban |

Inputs are validated on the server. Queries are parameterized. Owner and administrator access is enforced in Express.

## Database files and migrations

- server/database/schema.sql creates a new database schema.
- server/database/seed.sql supplies Filipino recipes and ingredient aliases.
- server/database/queries.sql documents matching, Trusted status, ratings, and dashboard queries.
- server/database/sessions.sql adds MySQL sessions to an existing database.
- server/database/moderation.sql adds moderation history and imports prior report decisions.
- server/database/email-auth.sql adds signup confirmation/reset-code storage and verification fields; applied to TiDB with the migration administrator.

The local database has had the session and moderation migrations applied. The new moderation table was verified using the app database account. Other databases need the applicable migration run once as described in README.md.

## Security notes

- Git ignores .env files, dependencies, build outputs, and Playwright artifacts.
- The MySQL app account has SELECT, INSERT, UPDATE, and DELETE privileges on the Ulamify database. Schema work uses the MySQL administrator.
- Passwords are bcrypt hashed. MySQL stores a hash of each session ID.
- Sessions expire after eight hours. Admin and member cookies have distinct names, signatures, and paths.
- Mutations require an allowed Origin. Express uses Helmet, JSON body limits, and rate limits.
- Production startup validates HTTPS origins, a single trusted proxy, verified database TLS, real mail delivery and a persistent secret. Render's assigned public URL supplies email links and the exact permitted origin.

## Tests and verification

The Phase 12 report records 14 API/database tests and 20 desktop/mobile browser test executions passing. Four optional participant tasks are marked not performed. The recent Moderation Desk changes also passed all 14 API tests and desktop/mobile moderation tests.

Commands:

    npm.cmd test
    npm.cmd run test:api
    npm.cmd run build
    npm.cmd run test:e2e

See testing/test-report.md and testing/test-cases.csv. MySQL tests use the configured local database and clean up their fixture accounts and content.

## Pending work

The complete feature and accessibility upgrade sequence is in [UPGRADE-PLAN.md](UPGRADE-PLAN.md). It covers pantry results, shopping lists, Browse, recipe stories and photos, cooking tools, saved collections, password recovery, language support, performance, accessibility verification, and deployment.

Upgrade phase 1 has a recorded local baseline and shared accessibility fixes. See [the phase 1 review](testing/upgrade-1-review.md) for the checks performed and human evaluation still required. Upgrade phase 2 now provides clearer matches and missing-quantity review. See [the phase 2 review](testing/upgrade-2-review.md). Upgrade phase 3 now adds editable browser shopping lists with bought marks, copy and print. See [the phase 3 review](testing/upgrade-3-review.md). Upgrade phase 4 adds editorial discovery collections, clearer Browse previews, history and focus handling. See [the phase 4 review](testing/upgrade-4-review.md). Upgrade phase 5 adds optional regional variation and serving suggestions, author story presentation, editor preview, and compatibility for older updates and drafts. See [the phase 5 review](testing/upgrade-5-review.md). Upgrade phase 6 adds secure photo upload, replacement/removal, descriptions, photo-free recipes, and responsive images stored in MySQL. See [the phase 6 review](testing/upgrade-6-review.md). Upgrade phase 7 adds a cooking companion with text sizes, step-specific quantities, accessible navigation and an explicit page-local timer. See [the phase 7 review](testing/upgrade-7-review.md). Upgrade phase 8 adds private saved-recipe collections with create/rename/delete, multi-collection membership and favorite cleanup. See [the phase 8 review](testing/upgrade-8-review.md). Upgrade phase 9 adds linked form errors, member/admin password recovery, credential-version session revocation and a local Mailpit inbox. See [the phase 9 review](testing/upgrade-9-review.md). Real Brevo delivery is now configured; the later email-auth review supersedes the original reset-link flow. Upgrade phase 10 implements English/Filipino interface dictionaries, remembered language selection, language tags and locale formatting, canonical ingredient display labels, and author translations with original fallback and stale detection. See [the phase 10 review](testing/upgrade-10-review.md) for verification and the human language/screen-reader checklist. Upgrade phase 11 adds route loading, responsive hero preloading, database-paginated summaries, stable search/matching totals, and broader accessibility/performance verification. See [the phase 11 review](testing/upgrade-11-review.md) for measured results and the explicit human accessibility checks still needed before a conformance claim. Upgrade phase 12, production launch, remains pending.

### Before public launch

1. Public deployment is not complete. The selected setup is now one free Render Node service for React and Express, with the existing TiDB and Brevo services. [Deployment instructions](testing/deployment.md) include the exact build/start commands and private settings import.
2. Production configuration and local deployment checks are implemented. Push the source, create the Render service, import the ignored private settings export, and verify the public host's HTTPS cookies, trusted origin and health check.
3. Keep the existing migrated TiDB data; do not import it or seed it again. Verify backups, required future migrations, and hosted runtime access.
4. Deploy and verify signup, separate member/admin sessions, recipe search, image loading, moderation actions, and database persistence.
5. Add launch metadata, sitemap and robots settings, connect the domain to Google Search Console, and request indexing. Search discovery and ranking are not guaranteed.

### Product and school project follow-up

- Continue reviewing the pages. Fix any visual problems or bugs reported during use.
- Verify hosted photo persistence and backup restoration during the production launch phase; local photo uploads are implemented.
- Complete the four optional participant usability tasks if the school paper requires participant testing.
- Add production monitoring and any additional account safeguards needed after selecting a host.

## Project state

Ulamify is a locally runnable, MySQL-backed recipe-sharing application with member features, a separate admin interface, and automated tests. GitHub contains an earlier checkpoint. Commit and push changes newer than that checkpoint when ready. Public deployment and search-engine visibility are pending.

