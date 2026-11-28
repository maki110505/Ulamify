# Upgrade phase 10 — Filipino and English support

## Goal and scope

Provide both interface languages across discovery, accounts/recovery, recipe reading and publishing, reviews/reports, cooking, shopping, saved collections, profiles, the community dashboard, and the moderation desk. Preserve application state and canonical data when the language changes.

Implementation and automated verification are complete for the documented local scope. This report does not claim native-speaker approval or full WCAG conformance. Human language and assistive-technology checks remain part of the release review, as in earlier upgrade phases.

## What changed

- A shared language selector is available in the public navigation, admin desk, and admin recovery header. The preference is stored in `ulamify.language`, and `html.lang` and page titles follow it. The homepage title remains simply `Ulamify` as requested earlier.
- Shared interface dictionaries contain English fallback keys and Filipino wording. Existing bilingual message pairs were extracted into `client/src/lib/interfaceCatalog.js`; reusable/template messages are in `messages.js`. Discovery, cooking, collection, and form dictionaries cover their specialized wording. Arbitrary user text is never translated through the interface dictionary.
- Shared validation, loading, retry, dialog, photo, publishing and moderation controls have both languages. Server validation metadata lets the client translate field constraints without exposing rejected input. Unknown future error messages retain an English fallback marked as English.
- Existing form errors update their wording on language changes, keep entered values, and preserve focus on the selector. The header uses the same responsive breakpoint in both languages so a language change does not hide the focused control.
- Known recipe passages use the declared content language independently of the interface. Unknown-language legacy recipes, reviews and biographies remain explicitly unknown rather than being guessed. Recipe image descriptions retain the original content language.
- Ingredient labels cover the seeded ingredient set. English and Filipino display labels do not change matching aliases, canonical names, ingredient links, quantities, stored shopping entries, categories, collection IDs, API enums, or filters. Unknown/custom ingredients keep their original labels.
- Currency, displayed rating/count formatting, and admin dates use explicit `en-PH` or `fil-PH` locales. Numeric form values remain API-compatible.

## Author translations and persistence

The additive `server/database/translations.sql` migration creates `recipe_translations`, keyed to its recipe with cascading deletion. It stores `original_language`, `translated_language`, translated JSON content, and a source hash. It was already applied locally; this continuation requires no new schema or table migration. Display-label aliases are added separately with a data-only, idempotent sync.

Recipe create/update accepts optional `originalLanguage: "en" | "fil"` and `translation`. A translation contains the opposite `language`, `title`, `description`, each step's `title` and `text`, and optional kitchen note, regional variation, and serving suggestion. The number of translated steps must match the source. Existing authorization and transactions protect these writes.

- The recipe API returns `translation.needsReview` by comparing its saved hash with the current source title, story, notes, ingredients, and steps. An outdated translation is not presented as current.
- The original remains available through the recipe/cooking language toggle. When no current translation exists, the original and a clear fallback are shown. Declared source language is displayed; undeclared legacy language is not invented.
- Drafts retain translation content and dirty state. Merely editing the original does not silently approve an old translation. Publishing changed translations requires the author's explicit review.
- Adding/removing a method step updates the corresponding translation field positions. Ingredient links continue to follow canonical indexes.
- Removing a translation preserves either declared source language, including English. Older updates omitting translation fields preserve stored translation metadata. Empty source-language records do not pretend that translated content exists.

New checkouts can apply the existing migration from `C:\ulamify` with:

```powershell
npm.cmd run db:translations -w server
```

For an existing database, also run npm.cmd run db:ingredient-labels -w server once. It was run successfully in this workspace and added 19 missing aliases. This data-only sync uses the application account, adds aliases for localized display names, and preserves existing mappings. New seed imports already include these aliases.

The translations command uses the existing private MySQL root prompt for schema work. The application account retains its limited permissions. Do not commit `.env` or database credentials.

## Files

- Language/state: `client/src/context/LanguageContext.jsx`, `components/LanguagePicker.jsx`, `App.jsx`, `components/Layout.jsx`.
- Dictionaries and display helpers: `client/src/lib/messages.js`, `interfaceCatalog.js`, `interfaceWords.js`, `formLanguage.js`, `cookingLanguage.js`, `collectionLanguage.js`, `ingredientLabels.js`, `locale.js`, and `recipeTranslation.js`.
- Interface integration: page/component files in `client/src/pages/` and `client/src/components/`, including the editor, moderation desk, reader, cooking mode, forms, collections and shopping list.
- Persistence/API: `server/database/translations.sql`, `ingredient-labels.sql`, `seed.sql`, `server/scripts/sync-ingredient-labels.js`, `server/src/data/mysql-store.js`, shared recipe validation in `server/src/routes/api.js`, and validation metadata in `server/src/middleware/errors.js`.
- Verification: `client/e2e/language.spec.js`, `phase10-journeys.spec.js`, existing browser regressions, `server/test/recipe-crud.test.js`, and `error-localization.test.js`.

## Verification

Commands, run serially from `C:\ulamify`:

```powershell
npm.cmd run build
npm.cmd run test:api -- --test-concurrency=1
npx.cmd playwright test --workers=1
```

- Production build: passed.
- API suite: **21 passed**, none failed or skipped. Includes real MySQL translation persistence/staleness, source-language retention, ownership, matching aliases, sessions, moderation and recovery. The error-localization test checks static public API error coverage and seeded ingredient-label coverage, and verifies that validation metadata excludes submitted values.
- Final browser suite: **76 passed** (38 desktop and 38 mobile), none failed, flaky or skipped; runtime approximately 8.3 minutes, including request-limit waits. The corrected build passed the complete suite. Compact machine-readable results are in [results/upgrade-10-verification.json](results/upgrade-10-verification.json).
- Dedicated bilingual journeys cover signed-in state, selected filters/category, pantry names, a selected saved collection, unsaved form fields, draft reload, cooking step/timer deadline, original/translated passage tags, and admin report selection. They include 320-pixel overflow checks. Existing real-database browser tests cover author publication, photos, moderation and email recovery.

During implementation, the dictionary extraction left one old helper call in the report dialog. The browser tests caught it; the dialog now uses stable reason values and the shared dictionary. A translation-preview language expression was also corrected after the author-flow check caught it. The full final regression passed with both corrections in place.

## How to check it yourself

1. Run `npm.cmd run dev`; open the site and choose Filipino using **Language / Wika** in the navigation menu. At narrower desktop widths, the selector is inside **Menu**.
2. Add `bawang`, choose a budget and category, then switch to English. Pantry entries and selected filters should stay selected. The underlying category remains its canonical API value.
3. Sign in, open a recipe draft, enter a name/story, and switch languages. The text and sign-in should remain. Save a draft and reload to confirm it persists.
4. Set the original language in the recipe editor. Add the other-language translation, preview both versions, review every step, confirm the review checkbox, and publish. Select the translation language on the reader. Both the translation and original should be reachable.
5. Edit only the original and save. The previous translation should be marked for review, and the reader should fall back to the original until reviewed and updated.
6. Start the cooking timer, move to the next step, and switch languages. The current step and remaining time should continue. **Show original** changes the instructions, not the site preference.
7. On the admin desk, select a report and change language. The same report should remain selected; moderator actions continue to send the original API values.

## Human release checks and limits

These are explicit manual checks, not automated pass claims:

- A fluent Filipino reader should review wording, dialect preferences, loanwords and ingredient terminology. Interface translation does not imply that user-written recipes have been linguistically reviewed.
- With NVDA or another screen reader, check a Filipino page containing English original instructions, both versions of the recipe, a validation summary, native ingredient suggestions, the language selector and modal close button. Correct `lang` attributes are implemented, but actual pronunciation also depends on installed voices and browser/screen-reader support.
- Check keyboard traversal at 200% zoom and the browser's own number/email validation in both languages. Native control behavior can vary by browser and operating-system language.
- Complete the broader accessibility/performance audit in upgrade phase 11. Do not describe the whole website as fully WCAG compliant solely because these tests pass.
- Ingredient quantities, custom content, proper names, licenses, usernames, URLs and technical identifiers are intentionally preserved. Unrecognized content has a usable original-language/unknown-language fallback.

No commit, push or deployment was performed by this work.

## Common errors

- **Language selector not visible:** open **Menu**. The same compact-navigation breakpoint applies to both languages; this avoids hiding the focused selector during a switch.
- **`recipe_translations` missing:** run `npm.cmd run db:translations -w server` once against the intended database. Schema creation uses the private administrator prompt; keep the root password out of chat and Git.
- **Translated ingredient name does not match:** run `npm.cmd run db:ingredient-labels -w server`, then reload the browser to refresh its alias dictionary. Existing mappings are preserved; investigate any conflicting custom alias rather than overwriting it blindly.
- **The original recipe is shown:** a translation may be absent, for the other language, or stale. The owner can review/update it in the editor. No machine-generated translation is substituted.
- **Language preference does not survive refresh:** the browser may block local storage. The current selection still works for that visit; allow site storage to remember it.
- **File picker or another native control uses English:** browser/operating-system controls follow installed language support. The surrounding app labels are translated; see the manual browser/assistive-technology checklist above.

## Security checks

- Existing authentication, separate member/admin sessions, ownership and moderation authorization remain enforced by the server and passed the API/browser regressions.
- Only the owning author can update recipe translation data. Writes remain transactional, and recipe deletion cascades to translation records.
- Interface language never changes IDs, API enums, ingredient identity or authorization decisions. Templates render as React text; custom content is not evaluated or translated as interface code.
- Public validation metadata contains constraints, not submitted passwords or other rejected values. Unknown dictionary keys, including JavaScript prototype-property names, keep safe text fallbacks.
- The alias sync uses existing application data privileges and does not grant DDL privileges or replace existing alias mappings. No credentials or private environment files were changed or staged.
