# Upgrade phase 3 — Browser shopping lists

## Delivered

- Added /shopping-list and a Shopping list link in desktop and mobile navigation.
- Added missing-ingredient actions to pantry result rows, quantity-review dialogs, and recipe details.
- If no pantry is selected, recipe details offer all listed ingredients.
- Items keep the original quantity string, recipe title, and serving count.
- Users can edit the ingredient name or quantity, mark an item bought, remove individual entries, and clear the list after confirmation.
- Ingredients from multiple recipes are grouped by normalized name. Each recipe retains its own quantity and serving count.
- Re-adding a recipe preserves edits and bought marks for items already present. Removed items can be added again.
- Copy exports a grouped plain-text list with recipe context and bought marks. If clipboard permission is denied, a read-only text area and Select list text action provide a manual fallback.
- Print opens the browser print workflow. Print styles hide navigation and action buttons while preserving items, source recipes, servings and bought marks.

## Storage decisions

This phase uses localStorage under ulamify.shopping.v1. The list belongs to the current browser origin and is shared by visitors and accounts using that browser. It is accessible to guests. It is not synchronized across devices or separate local hostnames.

The existing recipe API supplies canonical ingredient names and quantity strings. It does not expose numeric ingredient IDs in recipe ingredient DTOs. This implementation uses those canonical names as ingredient identities and preserves the original recipe/name pair to avoid duplicate additions. No database migration is required.

The storage format is versioned and validated. It limits the list to 1,000 entries and bounds text lengths. Browser storage errors leave a working in-memory list and show instructions to copy before closing. Clearing browser data removes the saved list.

Where Web Locks is available, mutations read and write the latest list under a shared lock. Storage events refresh other open shopping tabs. Browsers without Web Locks use a direct read/write fallback, where simultaneous writes can overwrite each other.

Edits are independent of the recipe. Recipe quantities and ingredient records in MySQL are unaffected. The list is a snapshot, so later edits or deletion of a recipe do not silently rewrite an existing shopping entry.

## Changed files

- client/src/lib/shoppingList.js
- client/src/components/ShoppingListButton.jsx
- client/src/pages/ShoppingList.jsx
- client/src/components/RecipeRow.jsx
- client/src/pages/Recipe.jsx
- client/src/components/Layout.jsx
- client/src/App.jsx
- client/src/styles.css
- client/e2e/shopping.spec.js

## Verification

The production build passed. Eight desktop/mobile browser executions covering shopping and pantry interaction passed. A final four-execution shopping run also passed after adding visual captures and the 1280-pixel desktop navigation check.

Checks cover:

- Guest access from recipe details.
- Fractions and “to taste” preserved through storage and display.
- Quantity editing, bought marks, and reload persistence.
- Duplicate additions preserving edited quantities and bought state.
- Two recipes grouped under one ingredient while keeping separate quantities.
- Removal reflected in another open tab.
- Copy content with source recipes and serving counts.
- Clipboard failure and selection of fallback text.
- Storage write failure with a visible warning and working in-memory list.
- Clear-list confirmation and cancellation.
- Print invocation and print-media visibility of recipe context.
- Phone reflow at 320 CSS pixels.
- Existing pantry alias and quantity-review behavior.

The desktop and mobile screenshots were visually inspected. Clipboard success is checked with an instrumented API. Actual OS clipboard permission and printer dialogs depend on the user's browser/device. Physical printing and assistive-technology evaluation remain manual checks.

## Try it

With the development app running:

1. Open http://127.0.0.1:5173/find and choose Try an example pantry.
2. Remove bay leaves.
3. On Chicken adobo choose Add missing to shopping list.
4. Follow Open shopping list, or use Shopping list in navigation.
5. Edit a quantity, mark an item bought, then refresh. Both changes should remain.
6. Add missing items from another recipe to see grouped ingredient names and separate quantities.
7. Use Copy list or Print list.
8. Remove individual entries, or clear the list through its confirmation dialog.

Repeat automated checks from the project folder:

    npm.cmd run build
    npx.cmd playwright test shopping.spec.js pantry-ux.spec.js

The standard Playwright configuration uses port 5317. Implementation verification used an isolated test server on port 5492. Browser fixtures are supplied through intercepted responses and are not inserted into MySQL.

## Next

Upgrade phase 4 improves Browse collections, result selection, previews, mobile navigation and search feedback.

