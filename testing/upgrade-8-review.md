# Upgrade phase 8 — Private saved-recipe collections

## Goal and behavior

Members can organize favorites into private collections such as Try this week and Family favorites. The Saved page retains All saved recipes, including favorites from before this migration. A recipe can belong to several named collections.

Collection membership requires an existing favorite. Removing a favorite removes its memberships in every collection. Clearing collection selections keeps the favorite. Deleting a collection deletes its memberships but preserves its saved recipes. Public discovery collections on Browse remain separate from private saved collections.

The page provides create, rename, delete confirmation, Organize, collection counts and selection in the URL. Collection navigation remains visible on mobile. Names wrap, form fields have labels, modals retain the existing keyboard behavior, selections focus the results heading, and feedback uses status/error regions. Text is rendered as React text, including user-created names.

Collection names contain 1–60 characters after trimming, excluding control characters. Names are unique per member using the database's utf8mb4_unicode_ci comparison, including case-insensitive duplicate detection. Members may create up to 50 collections. Collection writes have a member-specific limit of 120 per 15 minutes, in addition to the existing API limit.

## Database

`server/database/saved-collections.sql` adds two InnoDB, utf8mb4 tables and does not rewrite existing recipes or favorites. The same definitions are included in `schema.sql` for fresh installations.

- `saved_collections`: ID, owner, name, timestamps; unique owner/name and owner/ID pairs; owner deletion cascades.
- `saved_collection_recipes`: owner, collection ID, recipe ID, creation timestamp; a composite primary key prevents repeated memberships.
- A composite foreign key to `(user_id,collection_id)` ensures the member owns the collection.
- A composite foreign key to favorites `(user_id,recipe_id)` ensures the recipe is saved by that member. Favorite deletion cascades membership deletion. Recipe and account deletion also remove affected links through the existing foreign keys.

Run the additive migration from `C:\ulamify`:

```powershell
npm.cmd run db:collections -w server
```

Enter the MySQL root password privately at the prompt. Expect **Saved recipe collections ready.** The application account keeps only its existing CRUD permissions. This command can be rerun because both table creations use IF NOT EXISTS.

Member mutations lock the account row first. This serializes collection changes and favorite removal for that member, including limit checks and simultaneous membership changes. Membership replacement validates every requested collection before deleting any old memberships; failure rolls back the complete transaction. Reads of collection metadata and memberships share a transaction snapshot.

## API

All endpoints below require the current member session. Even an administrator acting through member routes can access only their own collections. IDs belonging to another member produce the same read/update error as missing IDs. Collection deletion is an idempotent no-op when no owned ID matches.

| Method | URL | Input | Result |
|---|---|---|---|
| GET | `/api/my/collections` | None | Own collections, counts, recipe IDs and timestamps |
| POST | `/api/my/collections` | `{name}` | Created collection; 201 |
| GET | `/api/my/collections/:id` | Own collection ID | Collection plus full recipe records |
| PATCH | `/api/my/collections/:id` | `{name}` | Renamed collection |
| DELETE | `/api/my/collections/:id` | Own collection ID | Null; repeated deletion is safe |
| PUT | `/api/my/recipes/:id/collections` | `{collectionIds: []}` | The recipe's replacement collection set |

The existing POST/DELETE `/api/favorites/:id` routes now use the same transaction/locking convention. Repeated saving preserves memberships; repeated removal remains safe. Existing `/api/collections` discovery data is unchanged.

Typical failures: 401 for no session, 400 for invalid IDs/names/duplicate requested IDs, 404 for unavailable owned collections, 409 for a duplicate name, collection limit or a recipe that is no longer saved, and 429 for the write rate limit. Errors never include SQL or credentials. API responses retain Cache-Control: no-store and the existing origin restrictions.

## Files

- `server/database/saved-collections.sql` and `server/database/schema.sql`
- `server/scripts/check-db.js` and `server/package.json`
- `server/src/data/saved-collections.js`
- `server/src/routes/mysql-api.js`
- `server/src/middleware/errors.js`: handles both MySQL variants of a missing related row safely
- `client/src/components/SavedCollections.jsx`
- `client/src/components/RecipeRow.jsx`: Organize action and optional saved-state callback
- `client/src/pages/Personal.jsx`
- `client/src/hooks/useResource.js`: stable reload callback for refresh effects
- `client/src/styles.css`
- `server/test/saved-collections.test.js`
- `client/e2e/saved-collections.spec.js` and the updated Saved-page fixture in `integration.spec.js`

## Verification

The production build passed. All 17 API/unit/MySQL tests passed with test concurrency set to one. All 20 desktop/mobile browser executions passed in the final run across saved-collections, integration and flows. Two browser cases waited for the existing API quota window to reset. Desktop and emulated-mobile collection screenshots were visually inspected.

An initial browser run caught an inherited unlayered mobile rule hiding the collection rail. A matching mobile override now keeps Saved-page navigation visible, including at 320 CSS pixels; the affected full workflow passed in both projects on rerun. The direct foreign-key assertions also accept MySQL's two missing-reference error numbers, and API error handling safely accommodates either form.

The dedicated API test covers anonymous access, per-owner names, duplicate/invalid input, cross-account reads/edits/deletes, an administrator without collection ownership, direct foreign-key rejection of invalid memberships, atomic replacement, repeated requests, a new store instance reading persisted data, concurrent unsave/set operations, recipe deletion and the 50-collection cap. Temporary accounts and recipes are removed afterwards.

The browser tests exercise the real Saved-page workflow for creating collections, multi-collection assignment, duplicate-name recovery, renaming, reload persistence, deletion preserving favorites, membership removal, unsaving with cascade cleanup, missing collection URLs and 320-CSS-pixel layout. Network-fixture tests cover collection fetch failure, retry, preservation of All saved recipes, clearing private names after logout, and a late collection-save response after the member session ends. Existing integration and recipe flows are included as regressions.

Physical-device use, screen-reader speech and the complete accessibility evaluation remain phase 11 checks. Database persistence is verified locally; hosted backup/restore and real multi-device checks remain deployment tasks. Open Saved pages refresh on window focus and reload; changes are not pushed live to every open tab.

Repeat checks one command at a time:

```powershell
npm.cmd run build
npm.cmd run test:api -- --test-concurrency=1
npx.cmd playwright test saved-collections.spec.js integration.spec.js flows.spec.js --workers=1
```

## Try it

1. Start with `npm.cmd run dev` and sign in at `http://127.0.0.1:5173`.
2. Save two recipes and open Saved.
3. Choose **+ New collection** and name it **Try this week**.
4. Return to All saved recipes. Choose **Organize** on a recipe, check the collection and save.
5. Select the collection, rename it and reload to verify persistence.
6. Delete the collection and confirm its recipes remain in All saved recipes.
7. Create another collection, assign a recipe, then remove that recipe from saved. Its memberships should disappear.

If the new tables are missing, run the migration and check its final output. A duplicate-name message means another collection in this account already uses that name; change the name without leaving the form. If a recipe was unsaved in another tab, refresh Saved before organizing it again. A deleted collection URL can return through Show all saved recipes. On request failure, retry without recreating existing collections blindly.

## Security checklist

- Member authentication and owner checks on every private endpoint.
- Composite foreign keys enforce both ownership and favorite membership.
- Prepared SQL, bounded validated inputs and transactional writes.
- Existing allowed-origin protection, HttpOnly sessions and no-store responses.
- Safe duplicate/foreign-key errors, no secret values in browser code.
- Account-specific component lifetime prevents old collection names remaining after logout/account changes.

## Next

Upgrade phase 9: form accessibility and public password recovery. It will need a local email inbox or mail provider, and verified delivery. Wait for “next” before starting it.
