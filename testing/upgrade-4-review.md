# Upgrade phase 4 — Browse journal

## Delivered

Browse keeps selection-before-preview behavior and now includes an explicit result count, calmer screen-reader result announcements, clear-search control, selected-preview text, recipe cost, kitchen notes and Trusted status when available.

Selecting a dish puts focus on the preview and brings it into view. Back to results closes the preview and restores focus to the chosen dish. Recipe selection adds a browser history entry, so browser Back and Forward work with previews. Typing replaces the current search state and clears selection.

Search clearing preserves the active collection and returns focus to the search input. Collection fetch errors have a retry action. Invalid collection query values are rejected by the API.

Dishes without images now get a text-based “No photo yet” presentation in Browse, recipe details and recipe result rows. Image loading failure also switches to that presentation.

## Collection definitions

| Collection | Membership |
|---|---|
| All recipes | Current published recipe rows |
| Pang-araw-araw | Ten explicitly selected starter recipe IDs |
| Merienda | Pancit guisado and arroz caldo |
| ₱150 or less | Estimated total recipe cost at most ₱150 |
| 30 minutes or less | Listed cooking time at most 30 minutes |
| Community favorites | At least five reviews, with Browse requesting average-rating order |

Editorial membership is stored in server/src/data/collections.js. The selections deliberately reference stable seed recipe IDs and are independent of recipe categories. The module documents the selections for future curation. New recipes appear in All recipes and qualify for automatic budget/time/review collections according to their data. Adding a recipe to an editorial collection requires updating its explicit selection.

This phase uses the existing MySQL recipes and adds no tables or migrations.

## API changes

GET /api/collections returns collection IDs, labels and descriptions.

GET /api/recipes accepts an optional collection query alongside the existing category, budget, time, ingredients, text and sort filters. The existing array response is preserved for callers.

Browse currently filters the loaded collection text on the client. Phase 11 will move complete search/ranking before server pagination when paginated summaries are introduced.

## Files

- server/src/data/collections.js
- server/src/routes/mysql-api.js
- server/test/collections.test.js
- client/src/pages/Browse.jsx
- client/src/components/RecipePhoto.jsx
- client/src/components/RecipeRow.jsx
- client/src/pages/Recipe.jsx
- client/src/styles.css
- client/e2e/browse-collections.spec.js
- client/e2e/integration.spec.js

## Verification

The production build passed. All 15 API/unit/MySQL checks passed, including a new collection boundary and explicit-membership test.

Six desktop/mobile browser executions passed. They covered collection-backed previews and history, existing live search behavior, and the existing draft compatibility case included by the test selection.

Checks include:

- Two real seeded recipes in Merienda.
- Budget collection returns only recipes costing at most ₱150.
- Invalid collection is rejected with HTTP 400.
- A missing photo gets its text presentation.
- Kitchen notes appear in the preview.
- Keyboard activation focuses the preview.
- Back to results closes preview and restores list focus.
- Browser Back and Forward restore preview state and meaningful focus.
- Clear search preserves the collection, clears preview and focuses input.
- Desktop and mobile document widths stay within their viewports.
- Categories do not determine editorial membership.
- Budget 150 and time 30 boundary values are included.
- The five-review minimum is enforced.

The desktop Browse screenshot was visually inspected. Browser automation does not establish screen-reader usability or full WCAG conformance. Assistive-technology checks remain in phase 11.

## Try it

1. Open http://127.0.0.1:5173/browse.
2. Choose Merienda.
3. Select Arroz caldo and inspect the no-photo presentation.
4. Use Back to results and select Pancit guisado.
5. Read the kitchen note, then try browser Back and Forward.
6. Type a dish name, then clear the search.
7. Choose ₱150 or less and inspect recipe costs.

To repeat checks:

    npm.cmd run build
    npm.cmd run test:api
    npx.cmd playwright test browse-collections.spec.js integration.spec.js -g Browse

Verification used isolated port 5493. The standard Playwright configuration uses port 5317.

## Next

Upgrade phase 5 improves recipe stories, regional variations, serving suggestions, and author presentation.

