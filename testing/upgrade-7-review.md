# Upgrade phase 7 — Cooking companion

Completed 23 November 2026 for the local scope below.

## Delivered

- A calm two-column cooking workspace on desktop and a single column on narrow screens.
- Three instruction and ingredient text sizes (18, 22 and 26 CSS pixels). The preference is saved in this browser when storage is available; browser zoom remains usable.
- Previous and Next controls, progress, and a clear final return to the recipe. Navigation focuses the new step heading, whose description includes the step count and instructions.
- Ingredient quantities for the current step, plus an expandable full list available throughout cooking.
- Optional author-selected step ingredients and quantity overrides in the recipe editor and preview. An empty selection falls back to the complete recipe list, including older recipes.
- Draft saving/restoration of those selections. Removing an ingredient removes its associations and remaps the remaining indexes before submission.
- A timer with a user-entered duration of 1–180 whole minutes, explicit start, pause, resume, cancel and restart.
- Running countdowns use a deadline rather than subtracting one second per callback. A visibility-change update catches up after browser throttling. Completion changes a polite status message; seconds are not live-announced.
- One persistent timer action keeps keyboard focus when its label changes. Cancelling returns focus to Start timer.

The timer is local to the current cooking view. Navigating between steps preserves it. Leaving cooking mode, reloading, or closing the tab/browser resets it. Background execution may delay the completion message. There is no background notification, sound alarm, wake lock, or server timer. The UI explains its page-open requirement.

## Database and API

New file: `server/database/cooking.sql`. Fresh installs also get its table from `schema.sql`.

The `recipe_step_ingredients` table has a composite primary key and composite foreign keys to both `recipe_steps` and `recipe_ingredients`. Each relationship is restricted to the same recipe. Deleting a step, ingredient, or recipe cascades its links. An optional quantity string supports author guidance such as “2 cloves” or “half the water”; it is not an automatic quantity calculation.

The user applied the migration using:

```powershell
npm.cmd run db:cooking -w server
```

The application account retains only SELECT, INSERT, UPDATE and DELETE permissions. The successful MySQL tests verify that the table is available.

Existing recipe POST/PUT endpoints accept an optional `ingredients` array inside each step:

```json
{"title":"Prepare","text":"Prepare half the garlic.","ingredients":[{"index":1,"quantity":"2 cloves"}]}
```

`index` is zero-based in the submitted recipe ingredient array. Omit `quantity` or send an empty string to use the full ingredient quantity. The API rejects duplicate indexes, out-of-range indexes, and oversized override text. The repository resolves indexes to ingredient IDs inside the existing recipe-save transaction. Reads translate them back using ingredient position. Steps without links retain the older `{title,text}` response shape. Recipe updates replace the submitted ingredient and step lists, including their links.

No new public endpoint is needed. Existing owner authorization, origin checks, sessions, rate limits, prepared SQL and transactional saves still apply. Matching and canonical ingredient alias handling are unchanged.

## Files

- `client/src/pages/Cooking.jsx`
- `client/src/components/CookingTimer.jsx`
- `client/src/components/StepIngredientsEditor.jsx`
- `client/src/pages/Editor.jsx`
- `client/src/lib/recipeDraft.js`
- `client/src/styles.css`
- `server/database/cooking.sql` and `schema.sql`
- `server/scripts/check-db.js` and `server/package.json`
- `server/src/routes/api.js`
- `server/src/data/mysql-store.js`
- `server/test/recipe-crud.test.js`
- `client/e2e/cooking.spec.js` and `cooking-editor.spec.js`

## Verification

The production build passed. All 16 API/unit/MySQL tests passed with test concurrency set to one. The recipe CRUD test now checks stored step links and quantity overrides, public readback, invalid indexes, duplicate indexes, excessive override length, unchanged data after failed updates, link cleanup, and existing ownership rules.

All 12 desktop/mobile browser executions passed across cooking, cooking-editor and existing flows. The editor test uses real MySQL accounts and recipes, checks draft reload, index remapping after ingredient removal, preview, published readback, cooking mode, and clearing associations. Temporary fixtures are removed afterwards.

The final timer focus improvement was followed by another successful production build and two targeted desktop/mobile timer executions. They check focus through control changes, invalid minutes, paused time, a simulated background time jump, completion, navigation persistence, and cancellation. Screenshots of desktop and emulated mobile cooking layouts were visually inspected before that final timer-control adjustment. Layout tests include a 320-CSS-pixel viewport.

Initial verification attempts failed because Windows had almost no free committed memory; these were process crashes, not test assertion failures. After the user freed memory, the build and sequential verification completed normally.

Physical-device, screen-reader speech, 200% zoom and full WCAG evaluation remain human checks in phase 11. Focus targets, descriptions, live-region configuration and keyboard controls are covered here; this is not a complete accessibility conformance claim.

Repeat the checks one command at a time:

```powershell
npm.cmd run build
npm.cmd run test:api -- --test-concurrency=1
npx.cmd playwright test cooking.spec.js cooking-editor.spec.js flows.spec.js --workers=1
```

## Try it

1. Run `npm.cmd run dev` from `C:\ulamify` and open `http://127.0.0.1:5173`.
2. Open a recipe and select **Start cooking**.
3. Use Larger text and Smaller text. Move forward and back; expand All ingredients to consult quantities.
4. Start a one-minute timer. Pause it, wait, resume it, and change steps. Confirm completion appears without resetting the countdown on navigation.
5. Edit one of your own recipes. Under a method step, select an ingredient and optionally specify a partial quantity. Save and reopen cooking mode.
6. Remove that selection and save. Cooking mode should show the complete ingredient list for that step again.

If MySQL reports a missing `recipe_step_ingredients` table, run the migration above and enter the root password privately. If an ingredient selection fails validation, reopen the editor and select from the current ingredient list. If the timer disappears after reloading or returning to the recipe, this is the documented page-local behavior.

## Next

Upgrade phase 8: private saved-recipe collections. Wait for the user's “next” before starting it.
