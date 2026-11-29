# Post-signup cooking setup

## Behavior

New member registrations open `/welcome` once. The five screens cover goals, budget/time for a complete recipe, actual database categories, optional ingredients, and a review with edit links. All questions are optional. The design uses Ulamify's existing paper/forest palette and typography, native checkbox/radio controls, progress, and a short reduced-motion-aware step transition. It does not add unsupported meal schedules, diets, nutrition, appliance filtering or household scaling.

Existing accounts are not enrolled by the migration. Ordinary login keeps its existing destination. A member with unfinished signup setup gets a small Continue setup option, not an automatic takeover. Completing or explicitly skipping setup prevents automatic replay; `/welcome` redirects those accounts to Find. `/preferences` is an authenticated, manually opened editor, available in the member menu and on the owner's profile.

Drafts save after a 500 ms pause and before Next, Back, Save and finish later, or the home wordmark exit. A request in flight during a page close may not complete; the last server-acknowledged draft is the resumable version. Saving failures preserve current choices and offer retry/reload. Changing interface language keeps the current step and choices.

## Persistence and privacy

`server/database/preferences.sql` adds `user_preferences` with an owner foreign key, eligibility, status, step, revision, JSON draft, JSON applied preferences, and timestamps. Registration creates its eligible row in the same transaction as the account. Ordinary account creation helpers and existing users do not receive eligibility automatically.

- `GET /api/my/preferences`: authenticated member's own record, or an unconfigured default.
- `PUT /api/my/preferences`: authenticated, origin-checked and rate-limited. Input has `action` (`draft`, `complete`, `skip`), `revision`, `step`, and `choices`.
- Allowed goals: `ingredients`, `budget`, `discover`, `share`.
- Limits: four unique goals, ten categories, fifty ingredients, defined budget/time presets or null. Categories must exist; ingredient aliases resolve to existing canonical ingredient names.
- Draft writes do not replace applied preferences. Complete copies choices to applied preferences. Skip ends pending onboarding without applying its draft.
- Row/account locking and a revision check reject stale saves with 409. Client writes are serialized; Next waits for pending saves. There is no body-supplied owner ID or admin override. Preferences are absent from public profile responses and never set roles.
- API responses retain no-store behavior and existing session/CSRF checks. No credentials or health information are collected by setup.

## Immediate personalization

Find applies completed budget and time defaults and preferred categories before SQL pagination. The new `categories` query parameter is a JSON array; existing singular `category` remains an explicit override. Saved pantry ingredients provide a starting point. Budget goals prefer cost order when no ingredients are selected; discovery goals prefer recency; an active pantry keeps ingredient-match order. The sharing goal adds a direct Share your own recipe action.

People can override any filter, clear saved defaults with Show all recipes, or restore defaults with Use my preferences. These actions do not rewrite the profile. Cooking preferences can be edited and reviewed later; editing its draft does not change Find until the final save.

The browser working pantry is separate from saved defaults. Account-derived pantry data is tagged to its account and restored only after that session is verified; logout clears it. Guest pantry behavior remains device-local. Current working edits should survive a refresh for the same signed-in account, while finishing preference edits deliberately applies the newly reviewed pantry. Browser storage is a local convenience and may be unavailable; MySQL retains the saved preferences.

## Files

- UI: `client/src/pages/Onboarding.jsx`, `client/src/lib/setupLanguage.js`, `client/src/styles.css`.
- Entry/routes: `client/src/pages/Account.jsx`, `client/src/App.jsx`, `client/src/components/Layout.jsx`, `ProfileEditor.jsx`.
- State/results: `client/src/context/AppContext.jsx`, `client/src/pages/Find.jsx`.
- Persistence/API: `server/src/data/preferences.js`, `mysql-store.js`, `recipe-list.js`, `server/src/routes/mysql-api.js`.
- Migration: `server/database/preferences.sql`, `schema.sql`, `server/scripts/check-db.js`, `server/package.json`.
- Verification: `server/test/preferences.test.js`, `client/e2e/onboarding.spec.js`, updated signup and authenticated fixtures.

## Setup and commands

This local database's migration was run by the user and verified through the application account. For a new checkout, run the additive migration as the schema administrator:

```powershell
cd C:\ulamify
npm.cmd run db:preferences -w server
```

Keep the root password private at the MySQL prompt. The app account retains SELECT/INSERT/UPDATE/DELETE; it does not receive schema permissions. An unapplied migration causes registration to fail transactionally rather than leave a half-created setup account.

```powershell
npm.cmd run build
npm.cmd run test:api -- --test-concurrency=1
$env:E2E_BROWSER='chrome'
npx.cmd playwright test --project=desktop --workers=1
npx.cmd playwright test --project=mobile --workers=1
```

Run browser projects serially; each starts its own test-server request windows. These real-account journeys can otherwise exhaust the shared login request limit. On a machine with limited committed memory, close unused apps and use one worker; a temporary `NODE_OPTIONS=--max-old-space-size=384` was used for the runner.

## Verification

- Production build passed.
- MySQL API suite: 23 passed. Three targeted preferences/localized-error checks also passed after the final request-limit and message adjustments.
- Chrome 158.0.8127.88 desktop: all 49 tests passed in one run. See [desktop results](results/onboarding-desktop.json).
- Chrome phone emulation: 42 passed initially; all seven remaining checks passed on a targeted rerun. Six failures occurred while capturing full-page screenshots at the emulated high device pixel ratio. Those captures now use `scale: 'css'` to reduce bitmap size without changing page layout. A moderation test encountered a connection error loading reports and passed on rerun. See [initial phone results](results/onboarding-mobile-initial.json) and [follow-up results](results/onboarding-mobile-followup.json).
- All three onboarding scenarios passed in both browser projects, including real MySQL registration, private draft resume, completed personalization, and failed-save recovery. The working pantry retains same-account edits across reload and clears on logout.
- The initial Edge diagnostic had browser/screenshot interruptions; Chrome was used for the completed regression verification. No session, origin, or request-limit protection was disabled.
- The application `.env` files remain ignored; only `.env.example` templates are tracked. `git diff --check` passed.

Compact overall evidence is in [onboarding-verification.json](results/onboarding-verification.json). Phone emulation uses Chromium with an iPhone-sized viewport; it does not establish Safari compatibility on a physical iPhone.

Automated checks include a real signup, every step, Back/Next, alias selection, private draft resume, completion with immediately filtered/matched results, private profile editing, skip/replay prevention, ordinary login behavior, logout cleanup, large text at 320 CSS pixels, keyboard selection, failed-save recovery and axe scans of review states. Physical-phone browser behavior, virtual-keyboard interaction, native screen-reader speech, and fluent Filipino proofreading still need human review. Automated checks are not a complete WCAG conformance evaluation.

## Try it

For an account-free visual trial, open `/preview/setup`. This reuses the five setup screens outside the account/pantry provider, reads only public categories and ingredients, keeps choices in React memory, and never calls a mutation API. Finish preview confirms that nothing was saved; Try again or refresh clears the trial. It neither registers an account nor edits a signed-in member's preferences or working pantry. Preview does not demonstrate persisted recommendations; the real signup flow covers that behavior.

1. Keep MySQL and `npm.cmd run dev` running. Create a new test account at `/register`; existing accounts continue to their normal login destination.
2. Choose some goals, a whole-recipe budget and a cooking duration. Pick categories and select ingredients using English or Filipino search names.
3. Use Save and finish later, reload, then Continue setup. Confirm the previous step and choices return.
4. Finish the review. Find should display the saved limits/category summary and matching pantry results. Broaden the results or change filters without changing your saved profile.
5. Open Menu → Cooking preferences to edit. Only the final reviewed save updates applied preferences. Logout/login must not replay completed or skipped onboarding.

No commit, push, merge or deployment is performed by this feature.
