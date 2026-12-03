# TiDB migration progress

The `ulamify` database on TiDB 8.5.3 Serverless/Starter contains the imported local snapshot: **22 base tables, the `recipe_ratings` view, and 809 retained records** at cutover. The app's `server/.env` now uses the restricted cloud runtime account. TLS, exact runtime grants, authenticated API checks, data consistency and the active app health endpoint have passed. New app edits now go to TiDB; the old local database is retained as a separate fallback.

## Completed locally

- The user exported `backups/ulamify-before-tidb.sql` with MySQL Workbench. The file has the dump-completion marker, 22 base tables, data inserts and `recipe_ratings`. This is a local rollback backup, not a file to import unchanged into TiDB.
- `server/src/db/pool.js` now supports `DB_DRIVER`, `DB_TLS` and an optional CA file. TiDB, remote hosts and production require TLS. Certificate and hostname validation remain enabled. Existing loopback development configuration still works.
- Transactional `FOR SHARE` reads in recipe/media ownership, reports, saved recipes and meal plans now use the stronger `FOR UPDATE` lock, supported by both MySQL and TiDB. Locks have not been disabled or configured as ignored no-ops.
- `server/.env.tidb.example` is a tracked, empty template. `server/.env.tidb` is a separate ignored private migration administrator configuration. `server/.env.tidb.runtime` holds the separate restricted runtime credential; `server/.env` uses that runtime credential after the validated cutover.
- `npm.cmd run db:tidb:check -w server` is a read-only destination check: server identity, verified TLS socket, database, constraint settings and object count. It does not import data.
- `npm.cmd run db:tidb:prepare -w server` reads a consistent, read-only local MySQL snapshot and writes a uniquely named private bundle under `.local-data/tidb/`. It exports the current schema, typed row values and a manifest with per-table digests. JSON is canonicalized, image bytes use base64 and date precision is retained. It refuses unknown/missing source tables rather than silently dropping them. This small-database exporter caps the final bundle at 64 MiB; larger databases require a streaming migration.
- Preparation produced 22 table entries and 809 retained rows. Sessions and outstanding reset links are deliberately empty in the bundle. Accounts, password hashes, roles, content, uploaded-image bytes and saved preferences remain in the private bundle. No local or cloud rows were changed by preparation.
- The format-2 preparation also records column types/nullability/collations, primary/unique/foreign keys and CHECK counts. Physical column order is ignored when comparing schema definitions because past additive migrations appended columns; inserts and verification name every column explicitly.
- `server/scripts/tidb-migration.js` shares TLS/destination checks, private-bundle validation, schema comparison, parameter-safe identifiers and record verification. It uses `SHOW CREATE TABLE` for CHECK definitions because TiDB 8.5 does not list them in `TABLE_CONSTRAINTS`.
- `npm.cmd run db:tidb:import -w server -- <private-folder>` creates the checked-in schema only in an empty destination, then imports bound values in a data transaction. It verifies rows before committing. It refuses an occupied destination. Explicit `--resume-empty-schema` is available after a failed schema/setup attempt only when existing known tables contain no records; it does not delete or truncate tables.
- The imported private bundle is `.local-data/tidb/2026-12-03T15-40-20-887Z-03b2a44d`. Its ignored `import-receipt.json` records successful import verification. The initial attempt stopped before copying data because physical column order and CHECK metadata differed; the explicit empty-schema resume completed after fixing those comparisons.
- `npm.cmd run db:tidb:verify -w server -- <private-folder>` independently reconnects and compares schema, counts and checksums without importing anything. It is intended for the migration checkpoint, before genuine cloud app usage changes records.
- `npm.cmd run db:tidb:smoke -w server` probes rating CHECK, foreign-key and favorite uniqueness enforcement inside a transaction that is always rolled back, then starts an isolated loopback API with the cloud pool for public-read and signed-out-access checks. It sends no mail, leaves no fixture account and does not change the app's `.env`.

## Verification

The user saved the private connection file and the real cloud connection check passed: verified TLS/certificate/hostname, CHECK configuration ON, foreign keys ON and pessimistic mode. All 22 tables/809 records were verified within the import transaction and committed. A separate post-commit reconnection also passed schema/count/checksum verification for all 22 tables and 809 records after the smoke checks.

Cloud enforcement probes passed for rating range, recipe foreign keys and unique favorites; their temporary rows were rolled back. Cloud API smoke checks passed for health, ingredient aliases/matching, recipe details and attribution, SQL summaries/search, dashboard and rejection of signed-out favorite/admin access.

Restricted runtime validation passed all **4 tests across 3 existing test files**: calendar date boundaries; authenticated calendar scheduling/moves/swaps/replacement/undo, private ownership and concurrent slot protection; registration/login, sessions across app restart, recipe persistence/rollback, favorites and ban/session invalidation; private collection ownership, uniqueness, atomic membership changes and cascades. Fixture accounts/content were cleaned up. The cutover then rechecked both local and cloud records against the fresh private snapshot before updating configuration. This is focused cloud coverage; the full media/review/moderation/recovery regression and physical-browser checks remain broader follow-up work.

All **5** database-configuration/migration unit tests passed, including rejection of excessive/incomplete runtime grants, dotenv setting preservation and literal characters, unsafe identifiers/unsupported SQL rejection, physical-column-order compatibility, verified TLS enforcement, binary data, Unicode, dates, JSON scalar/null distinctions and order-independent digests. The full local API regression suite previously passed all 27 tests after the connection and row-lock changes. `git diff --check` passed. The active `db:check` confirms restricted TiDB privileges, and an isolated app instance using the real `server/.env` returned `provider: "tidb"` and `database: "connected"` at `/api/health`.

Small-pool concurrency review found a nested pool acquisition: dashboard transactions called recipe-summary loading, whose alias lookup requested another connection. Alias reads now accept/reuse the existing transaction connection. Two simultaneous dashboard HTTP requests both returned valid responses against the active two-connection TiDB pool; this check changed no records.

## Private configuration reminder

1. In TiDB Overview → Connect, choose Public, main branch, General and Windows when those controls are offered.
2. Copy host, port and complete username into `server/.env.tidb`. Generate a password if none is configured and enter it privately in that file. Keep `DB_NAME=ulamify`, `DB_DRIVER=tidb`, and `DB_TLS=true`. Leave the CA setting empty for the standard trusted Starter endpoint unless a provider certificate is required.
3. Save the private file and run from `C:\ulamify`:

   ```powershell
   npm.cmd run db:tidb:check -w server
   ```

4. Share only the success/error output, never the password, environment file or transfer bundle.

The owner exposed a TiDB database password in a screenshot. Reset that database password in TiDB Cloud and save the replacement privately in `server/.env.tidb` if it has not already been rotated. Never share a screenshot of this file. `DB_TLS_CA_FILE` is an optional filesystem path, not pasted certificate text; the standard trusted endpoint works with it empty.

## Still pending

- Broaden cloud testing to the full media, review, moderation and recovery regression suite and physical-browser verification. Core authentication, recipe persistence/rollback, private collections and calendar concurrency have already passed with the restricted runtime account.
- Email-code authentication and public website deployment follow the verified database migration.

## Restricted runtime and cutover commands

These staged commands were completed during cutover; **do not import the data again**. They are recorded for reproducibility. The cutover command deliberately refuses to run again once the normal configuration is already cloud-based. Run from `C:\ulamify`:

```powershell
npm.cmd run db:tidb:account -w server
npm.cmd run db:tidb:test -w server
npm.cmd run db:tidb:use -w server -- .local-data/tidb/2026-12-03T16-33-14-113Z-4263066d
npm.cmd run db:check -w server
npm.cmd run dev
```

- `setup-tidb-account.js` derives the required Starter instance username prefix from the separate migration administrator. It generates a new random password directly into ignored `server/.env.tidb.runtime`, creates the separate `ulamify_app` database account with `REQUIRE SSL`, and grants only SELECT/INSERT/UPDATE/DELETE on `ulamify.*`. It does not reset or reuse the administrator password. An existing account is reused only if its saved private credential authenticates and its existing grants have no extra privileges.
- `tidb-runtime.js` verifies TLS identity, full username and exact grants. It rejects global privileges, role grants, schema-administration permissions and GRANT OPTION. It safely replaces only the database settings in dotenv, retaining other app settings.
- `test-tidb-runtime.js` runs the existing MySQL-protocol persistence, private collection and meal-calendar test files serially using the restricted cloud account. Tests use temporary fixtures and cleanup. The ignored success receipt is tied to the private runtime configuration; no email is sent.
- `use-tidb.js` requires a successful runtime test receipt, rechecks both local and cloud data against the snapshot, writes a unique private local-settings backup under `.local-data/tidb-cutover/`, then atomically replaces only DB settings in `server/.env`. It refuses newer unmatched data and concurrent saved-file edits. It does not delete or modify local MySQL records.
- `db:check` recognizes the active TiDB configuration and verifies the restricted account with TLS. Local root-prompt schema/setup commands refuse to run against TiDB; reviewed cloud DDL needs the separate migration administrator.
- The development server startup identifies TiDB Cloud when selected. `/api/health` retains `storage: "mysql"` for protocol compatibility and adds `provider: "tidb"` so the cloud destination is visible without exposing connection credentials.

After restarting development, open `http://127.0.0.1:5173` and sign in again with an existing member account. Save a favorite, refresh Saved, schedule it in Calendar, then refresh Calendar. Recipe creation/edit/deletion should use only your own test recipe. New cloud edits do not sync back to the old local database. Do not blindly restore local configuration after cloud editing without first reconciling newer cloud records.

The private pre-cutover settings are `.local-data/tidb-cutover/cac8a247-b671-4f64-8c4b-403aa2bd774d/server.env`. The original session secret, mail settings and unrelated environment values were retained. All private configurations, transfer files and backups remain ignored by Git. Development processes were not left running by the checks; start them with `npm.cmd run dev`.

Cloud schema/data import and the normal-app configuration cutover are complete. No commit, push or public deployment was performed. Local MySQL and the private pre-cutover configuration backup remain available; ignored private exports/configuration remain outside Git.

Sources: [TiDB mysql2 connection guidance](https://docs.pingcap.com/developer/dev-guide-sample-application-nodejs-mysql2/), [TiDB constraints](https://docs.pingcap.com/tidb/stable/constraints/), [CHECK metadata](https://docs.pingcap.com/tidb/stable/information-schema-tidb-check-constraints/), [transaction differences](https://docs.pingcap.com/tidb/stable/pessimistic-transaction/), [Starter username prefixes](https://docs.pingcap.com/tidbcloud/select-cluster-tier/?compatibility=mysql&plan=starter).
