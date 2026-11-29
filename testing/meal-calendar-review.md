# Ulamify meal calendar

## Behavior

`/calendar` is a private member planner. It has a Monday-first week strip, expanded month view, Today, previous/next controls, a native date picker, and date/view URL parameters. Today is outlined, selection is filled, and dots indicate planned dishes. Date buttons support arrow-key navigation. The agenda contains Breakfast, Lunch, Dinner and Merienda, with one main dish per slot.

Entries show the current recipe title, compact photograph/fallback, cooking minutes and estimated whole-recipe cost. The daily total sums recipe costs, not individual portions or missing-ingredient costs. No calorie or nutrition estimates are invented. Deleted recipes leave an unavailable entry with the original title so users can replace or remove it.

Add to calendar appears on shared recipe rows, detail pages, Browse previews and homepage recipe features. Guests are directed to member login with a return destination. A new plan defaults to today and its first empty slot. Empty agenda slots prefill their day and meal slot. The shared picker has Saved recipes, All recipes, and For you, a debounced search, and six paginated results at a time. For you applies completed cooking-preference filters and the current pantry when available; it does not record additional ingredient-search events.

Move or change supports changing the date, slot and recipe. An occupied destination explicitly changes the action to Swap dishes and explains the exchange. Adding from a recipe cannot overwrite a filled slot. A successful save shows confirmation with a link to the planned day. Removal updates immediately, rolls back on request failure, and offers Undo. Undo cannot overwrite a slot filled since removal. It remains available until the next plan change or leaving the page.

The phone bottom navigation now includes Calendar (Plano in Filipino), alongside the five existing destinations. Desktop/tablet navigation, My kitchen and Saved also link to the calendar. The active calendar link is highlighted, and the measured footer height reserves space when larger text wraps. Dialogs and calendar routes are lazy-loaded; ordinary recipe pages do not fetch private plans until scheduling is opened. Account changes close the dialog and unmount private agenda/undo state. Plans are not stored in local storage.

## Persistence and API

The user ran the additive migration, and the app account independently verified `meal_plans`. The table is also included in the base schema. For another database:

```powershell
cd C:\ulamify
npm.cmd run db:meal-plans -w server
```

Enter the MySQL root password privately. The app account keeps SELECT/INSERT/UPDATE/DELETE permissions only.

`meal_plans` has an owner foreign key with cascading account deletion, nullable recipe reference with `ON DELETE SET NULL`, title fallback, revision and timestamps. A unique `(user_id, meal_date, meal_slot)` index enforces one dish per slot. Dates are local calendar dates between 2000 and 2100, never UTC timestamps.

| Method | Private endpoint | Input/result |
|---|---|---|
| GET | `/api/my/meal-plans` | `from`, `to`: real `YYYY-MM-DD` dates, inclusive, up to 42 days; returns current member's entries and compact recipe summaries |
| POST | `/api/my/meal-plans` | `date`, `slot`, `recipeId`; returns new entry, 201; occupied slot is 409 |
| PATCH | `/api/my/meal-plans/:id` | `date`, `slot`, `revision`, optional `recipeId`, optional `swapRevision`; move, replace or explicitly confirmed swap |
| DELETE | `/api/my/meal-plans/:id` | `revision`; returns the removed entry's date/slot/recipe ID for undo |

Slots are `breakfast`, `lunch`, `dinner`, `snack`. Impossible dates, oversized/reversed ranges and unknown body fields are rejected. The owner comes from the authenticated session. Foreign-owner entries return 404; banned members are rejected. Existing origin checks, HttpOnly sessions, no-store responses and global rate limits remain active. Calendar mutations also have a per-member limit of 120 changes in 15 minutes.

Each mutation locks the owner's user row in a transaction. Source and swap-target revisions must match; stale changes return 409. A swap frees the destination, moves the source and restores the other entry at the source position atomically. Queries use bound values and never read another member's plans to find a swap target.

## Main files

- `server/database/meal-plans.sql`, `schema.sql`, `server/scripts/check-db.js`, `server/package.json`: migration and command.
- `server/src/data/meal-plans.js`, `server/src/routes/mysql-api.js`: validation, repository and private routes.
- `client/src/pages/MealCalendar.jsx`: date selection, agenda, cost estimate and remove/undo.
- `client/src/components/ScheduleMealDialog.jsx`, `MealThumbnail.jsx`: shared recipe/date picker and constrained images.
- `client/src/context/MealPlannerContext.jsx`: shared scheduling action and account-scoped confirmation.
- `client/src/lib/mealCalendar.js`: local date helpers and English/Filipino copy.
- App, navigation, recipe rows, Browse, Home, detail and personal pages: access points.
- `server/test/meal-plans.test.js`, `client/e2e/meal-calendar.spec.js`: date, privacy, concurrency and browser coverage.

## Verification

- Follow-up phone navigation: all six checks passed across the initial run and one targeted rerun. The only interruption was Chrome's `net::ERR_INSUFFICIENT_RESOURCES` loading a route chunk; no application change was needed for that rerun. Calendar is now directly in the six-link bottom bar. The 320-pixel, 200%-text checks retain tap targets of at least 44 CSS pixels and correct reserved footer height. See [navigation results](results/meal-calendar-navigation.json).

- Production build passed; full API suite: **25 passed**, zero failures.
- Desktop core regressions: **16 passed** across the initial run and one matching follow-up. The matching check initially selected a recipe left by an interrupted test. That precisely identified test account was removed, then the check passed without changing matching behavior. Evidence: [initial desktop](results/meal-calendar-desktop-initial.json), [follow-up](results/meal-calendar-desktop-followup.json).
- Phone core regressions: **16 passed** in one run, including calendar, navigation, recipe CRUD, Browse, signup onboarding and the account-free onboarding preview. Evidence: [phone results](results/meal-calendar-mobile.json).
- Final calendar checks: **4 passed**, desktop and phone. These add cross-date moves, supported date boundaries, failed-removal rollback/undo and final toggle/thumbnail layout corrections. Evidence: [calendar results](results/meal-calendar-browser.json).
- Calendar review-state axe scans reported zero violations for the selected rule tags. The narrow Filipino layout passed with 200% text. The build keeps calendar and scheduling code in separate lazy chunks.
- Private `.env` files remain ignored; only configuration examples are tracked. `git diff --check` passed.

See [meal-calendar-verification.json](results/meal-calendar-verification.json) for the compact final status. All production request/session/origin protections remained enabled during verification.

API coverage checks valid/invalid dates, private access, forbidden origins, concurrent attempts at one slot, stale revisions, atomic swaps, replacements, undo, removed recipes and banned sessions. Browser coverage checks scheduling from details, saved-recipe selection, replacement, swap, removal, undo, reload persistence, month selection, arrow-key dates, logout privacy and failed-removal rollback. English and Filipino, 320 CSS pixels at 200% text, native keyboard controls and automated axe scans are included. Tests create temporary accounts/recipes and clean them up.

```powershell
npm.cmd run build
npm.cmd run test:api -- --test-concurrency=1
$env:E2E_BROWSER='chrome'
npx.cmd playwright test client/e2e/meal-calendar.spec.js --workers=1
```

Physical Android/iPhone browsers, native screen-reader speech and fluent Filipino proofreading remain human release checks. Chromium phone emulation does not establish Safari compatibility. Automated axe scans are not a full WCAG audit.

## Try it

1. Keep MySQL and `npm.cmd run dev` running. Log in to an existing member account.
2. Open Menu → Meal calendar, My kitchen → Meal calendar, or `/calendar`.
3. Select a day, add a recipe to a meal slot, then Schedule dish.
4. From a recipe detail or row, use Add to calendar and choose a day/slot.
5. Use Move or change; an occupied destination must show the Swap dishes explanation.
6. Remove and Undo removal; reload to confirm persistence. Log out to confirm the private agenda disappears.

No commit, push, merge or deployment is performed.
