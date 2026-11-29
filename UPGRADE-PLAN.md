# Ulamify improvement roadmap

Prepared 23 November 2026.

## Purpose and status

Build the complete set of improvements discussed in the design review, in manageable phases. The intended outcome is a more useful Filipino cooking experience with clearer discovery, better cooking tools, stronger community identity, faster pages, and accessible user journeys.

Upgrade phase 1 is complete for the documented local review scope. Its findings, fixes, baseline measurements, and outstanding human checks are in [testing/upgrade-1-review.md](testing/upgrade-1-review.md). Upgrade phase 2 is complete for pantry comparisons and quantity review, with native suggestion screen-reader checks still pending. See [testing/upgrade-2-review.md](testing/upgrade-2-review.md). Upgrade phase 3 is complete for browser shopping lists. See [testing/upgrade-3-review.md](testing/upgrade-3-review.md) for storage behavior and verification. Upgrade phase 4 is complete for Browse collections, previews and navigation. See [testing/upgrade-4-review.md](testing/upgrade-4-review.md). Upgrade phase 5 is complete for author stories, regional variation and serving suggestions. See [testing/upgrade-5-review.md](testing/upgrade-5-review.md). Upgrade phase 6 is complete for authenticated uploads, optional photos, descriptions and responsive media. Photos use MySQL storage for this version. See [testing/upgrade-6-review.md](testing/upgrade-6-review.md). Upgrade phase 7 is complete for cooking text controls, step ingredient quantities, editor associations and the page-local timer. See [testing/upgrade-7-review.md](testing/upgrade-7-review.md). Upgrade phase 8 is complete for private saved collections, owner-scoped membership changes, and favorite cleanup. See [testing/upgrade-8-review.md](testing/upgrade-8-review.md). Upgrade phase 9 is complete for the local form/recovery scope, with real SMTP provider delivery still a deployment check. See [testing/upgrade-9-review.md](testing/upgrade-9-review.md). Upgrade phase 10 is implemented for the documented bilingual interface and author-translation scope; human Filipino wording and assistive-technology release checks are listed in [testing/upgrade-10-review.md](testing/upgrade-10-review.md). Upgrade phase 11 implements route loading, paginated database summaries and performance/accessibility verification; its measured evidence and remaining human accessibility checks are in [testing/upgrade-11-review.md](testing/upgrade-11-review.md). Upgrade phase 12, production launch, remains pending. Existing functionality described here comes from the project files. Test reports describe their stated runs and environments.

These are **Upgrade phases**. The earlier MySQL project phases remain historical milestones. Original Phase 13, public deployment, is included in Upgrade phase 12.

Work through one upgrade phase at a time. Each phase ends with working code, appropriate verification, a short explanation of the changes, and a checkpoint before the user replies “next.”

## Existing work to build on

- React, Tailwind, Express, MySQL, member authentication, ownership, favorites, reviews, reports, and the separate admin desk already exist.
- Browse already filters as people type and previews a dish after selection.
- Ingredient matching already returns matched names, missing names, counts, and a percentage.
- Recipes have description and note fields, a category, serving count, cost, and cooking time.
- Recipe ingredients store quantity as a text string. Steps store a title and instructions.
- Current ingredient names are canonicalized through aliases. Translations must preserve canonical IDs.
- Cooking mode already has step navigation and a progress indicator.
- A local password reset script exists. Public email recovery still needs implementation.
- Some images are bundled and reused. New recipes currently default to an adobo image.
- Accessibility support includes labels, a skip link, focus styles, dialogs, and reduced-motion CSS.
- Production startup currently refuses to run until deployment configuration is supplied.

## Working agreements

- Preserve the established typography, colors, and Filipino identity while improving clarity.
- Retain the existing client/ and server/ structure. Reuse shared components and repository code.
- Apply additive database migrations and provide rollback or recovery instructions when a migration changes data.
- Preserve older recipes, drafts, image keys, saved recipes, and sessions where compatible with the change.
- Apply server-side permissions and input validation to each new feature.
- Include keyboard, loading, empty, failure, and mobile states as part of feature implementation.
- Update documentation and relevant tests alongside the affected feature.
- Choose hosting, mail, and image storage providers using current offerings when those phases begin. Account setup and paid services require the owner's participation.
- Treat “10x better” as an ambition. Measure task completion, errors, effort, and performance to judge actual improvements.

## Upgrade phase 1 — Establish the baseline and accessibility foundation

**Goal**  
Record the current experience and correct shared problems before adding new interactions.

**Deliverables**

- Walk through Find, Browse, recipe details, cooking, signup/login, editor, favorites, and the admin desk.
- Record reproducible issues and baseline page weight, loading, responsiveness, and layout shifts.
- Review shared typography, spacing, focus styles, image descriptions, heading structure, and control sizes.
- Check keyboard flow, zoom, narrow widths, text spacing overrides, reduced motion, and photo-overlay contrast.
- Fix shared component and navigation issues revealed by the review, including login page heading structure.
- Create a reusable accessibility verification checklist for later phases.

**Main existing files**  
client/src/styles.css, client/src/components/ui.jsx, client/src/components/Layout.jsx, client/src/App.jsx, client/e2e/, testing/.

**Dependencies**  
A running local app and representative sample data.

**Done when**  
The baseline is recorded, shared blockers found in the review are addressed, and each remaining issue has a reproducible description and a phase assignment. Record actual test environments and results.

## Upgrade phase 2 — Clearer pantry matches

**Goal**  
Help people judge what they can cook from each search result.

**Deliverables**

- Show matched count and total together, such as “4 of 5 ingredients matched,” alongside the percentage.
- Clearly group available and missing ingredients, with expandable details for longer recipes.
- Keep cost per recipe, servings, and cooking time easy to scan.
- Use direct actions to open the recipe or prepare a shopping list.
- Improve ingredient addition/removal announcements and result-count updates.
- Check ingredient suggestions with assistive technology. Improve the native datalist or replace it with a properly implemented combobox if testing finds usability barriers.
- Clarify filter behavior. The current filters apply immediately while an Update matches button also reloads results. Choose one understandable interaction.
- Refine the home pantry entry so it leads naturally into the finder and explains how to enter multiple ingredients.

**Main existing files**  
client/src/pages/Find.jsx, client/src/pages/Home.jsx, client/src/components/RecipeRow.jsx, client/src/components/PantryInput.jsx, client/src/context/AppContext.jsx, server/src/services/matching.js.

**Dependencies**  
Upgrade phase 1.

**Done when**  
A cook can identify the matched ingredients, missing ingredients, cost, and time without opening every recipe. Alias handling and the existing matching formula produce the same correct results.

## Upgrade phase 3 — Shopping list from missing ingredients

**Goal**  
Turn a recipe match into a useful list for the next shopping trip.

**Deliverables**

- Add a shopping-list action using missing canonical ingredient identities and original quantity text. The current recipe API supplies canonical names. Phase 3 uses those names without changing the API shape.
- Let users edit or remove items and mark them as bought.
- Support copying as plain text and printing with a readable print layout.
- Keep the recipe name and serving count with quantities.
- Proposed first version uses browser storage and works for guests. Label persistence clearly.
- If items from several recipes are combined, group matching ingredient names while retaining each recipe's quantity. Preserve fractions and “to taste.”
- Provide feedback when clipboard access fails and allow users to select the list text manually.

**Likely files**  
New client/src/pages/ShoppingList.jsx and a client/src/lib/ shopping-list storage helper, plus RecipeRow.jsx, Recipe.jsx, App.jsx, and styles.css.

**Dependencies**  
Upgrade phase 2. Cloud synchronization is a separate future choice if requested.

**Done when**  
Missing ingredients generate the correct list, edited items survive a refresh in the same browser, and copy/print output includes the correct quantities and recipe context.

## Upgrade phase 4 — A more useful Browse journal

**Goal**  
Improve exploration while preserving selection before preview.

**Deliverables**

- Refine result count, selected state, preview information, empty results, and search clearing.
- Keep keyboard focus and mobile scrolling predictable when opening and returning from a preview.
- Include an existing kitchen note in the preview when available.
- Add discovery collections such as Pang-araw-araw, Merienda, and Ulam under ₱150.
- Define the data behind each collection. Budget collections use cost filters. Meal-type or curated collections need deliberate tags or assigned recipes.
- Keep recipe categories and discovery collections conceptually distinct in the data model.
- Replace temporary photo fallbacks with a deliberate presentation for dishes awaiting photos.

**Main existing files**  
client/src/pages/Browse.jsx, Recipe.jsx, server/src/routes/mysql-api.js, server/src/data/mysql-store.js, server/database/.

**Dependencies**  
Upgrade phases 1–2.

**Done when**  
Search, collections, browser history, and preview work together on desktop and mobile. Every collection contains recipes that meet its stated definition.

## Upgrade phase 5 — Stories and regional cooking identity

**Goal**  
Make recipes reflect their authors and cooking traditions.

**Deliverables**

- Give the current author byline and kitchen note a clear position on the recipe page.
- Add optional regional variation and serving-suggestion fields where existing fields cannot represent the information.
- Use the existing description and note fields for introductory stories before adding duplicate storage.
- Let authors edit these details and see them in preview.
- Preserve attribution, reporting, and moderation access for new content.
- Extend draft validation and API validation to accept both old and new recipe shapes.

**Main existing files**  
client/src/pages/Recipe.jsx, Editor.jsx, Personal.jsx, client/src/lib/recipeDraft.js, server/src/routes/api.js, server/src/data/mysql-store.js, server/database/.

**Dependencies**  
Upgrade phase 4 establishes the display pattern.

**Done when**  
Older recipes render correctly and an author can publish an optional regional story and serving suggestion through the normal editor.

## Upgrade phase 6 — Real recipe photos and media optimization

**Goal**  
Allow cooks to share the right photo for their dish and deliver appropriately sized images.

**Deliverables**

- Allow photo-free publishing and remove the automatic unrelated photo assignment for new drafts.
- Add authenticated upload, replace, and remove actions with ownership checks.
- Choose durable image storage compatible with the future host.
- Validate uploaded image type, decoded content, dimensions, and size. Generate safe filenames and re-encode accepted images.
- Remove unnecessary metadata, create responsive variants, and store dimensions and asset identifiers.
- Add descriptive alt-text support where images communicate information beyond nearby text.
- Preserve rendering of existing bundled image keys.
- Optimize bundled photos as well as uploads, selecting WebP/AVIF and fallback formats based on support and measured quality.
- Handle failed uploads, abandoned uploads, replacements, and recipe deletion without deleting another recipe's asset.

Follow the upload guidance for content validation, storage, permissions, and request limits. [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)

**Main existing files**  
Editor.jsx, Recipe.jsx, Home.jsx, client/src/lib/api.js, server/src/app.js, server/src/routes/mysql-api.js, server/database/. New media modules and storage configuration will be named after selecting the provider.

**Dependencies**  
Upgrade phase 5. Storage account and credentials are needed for hosted uploads.

**Done when**  
Members can upload and replace their own photos, invalid uploads are rejected, legacy images still render, and delivered image sizes match the display size.

## Upgrade phase 7 — Cooking companion

**Goal**  
Make cooking mode comfortable to read and operate while preparing food.

**Deliverables**

- Add larger text controls and clear, high-contrast Previous/Next controls.
- Announce meaningful step changes, including the step title and instructions, with intentional focus management.
- Keep a full ingredient list with quantities available from every step.
- Add optional ingredient-to-step associations in the editor and database for relevant step-specific quantities.
- For older recipes, provide the full ingredient list until an author supplies those associations.
- Add an optional timer that the cook explicitly starts, pauses, resumes, or cancels.
- Calculate running timers from timestamps so background browser throttling does not accumulate countdown drift.
- Make timer completion visible and accessible without announcing every second. Explain behavior if the tab or browser closes.
- Keep a clear return to recipe details and progress through the method.

**Main existing files**  
Cooking.jsx, Editor.jsx, Recipe.jsx, styles.css, server/src/data/mysql-store.js, server/database/.

**Dependencies**  
Upgrade phases 1, 5, and 6. Timers may use user-entered duration, so automatic interpretation of recipe text is unnecessary.

**Done when**  
A cook can read, navigate, consult quantities, and use the timer with keyboard or touch. Existing recipes work without step associations.

## Upgrade phase 8 — Personal saved collections

**Goal**  
Help members organize recipes they want to return to.

**Deliverables**

- Create, rename, and delete private collections such as Try this week and Family favorites.
- Add or remove saved recipes from one or more collections.
- Keep All saved recipes available for existing favorites.
- Proposed membership rule requires recipes in a named collection to be favorites. Removing a favorite removes its collection memberships. Deleting a collection preserves its recipes in All saved.
- Add tables for owned collections and their recipe memberships, with uniqueness and foreign-key rules.
- Add authenticated collection endpoints with ownership enforcement, atomic membership updates, and predictable repeated requests.
- Provide loading, empty, duplicate-name, failure, and deletion states.

**Main existing files**  
Personal.jsx, RecipeRow.jsx, AppContext.jsx, server/src/routes/mysql-api.js, server/src/data/mysql-store.js, server/database/.

**Dependencies**  
Upgrade phase 1. Confirm the proposed membership rule during this phase if the user prefers another behavior.

**Done when**  
Members can manage collections across devices, older favorites remain accessible, and another account cannot access or alter a private collection.

## Upgrade phase 9 — Form accessibility and public password recovery

**Goal**  
Make mistakes and forgotten credentials recoverable through the website.

**Deliverables**

- Connect validation errors to fields and add a focusable error summary with links to invalid inputs.
- Preserve entered values after errors and provide clear submission feedback.
- Support password managers and pasting throughout member and admin sign-in and recovery.
- Add Forgot password and Reset password screens accessible from both login areas.
- Add recovery endpoints and a token table using random, expiring, single-use tokens stored as hashes.
- Keep responses consistent for registered and unregistered emails and apply abuse limits.
- Build reset URLs from trusted configuration. Consume tokens and update passwords atomically, then revoke account sessions.
- Keep admin and member session separation after reset. Redirect users to the appropriate sign-in page.
- Use a development mail inbox locally and a verified sender for production. Delivery must be verified with the selected email service.

The existing terminal reset command remains a local administrative tool. Public recovery requires secure token handling and email delivery. [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)

**Main existing files**  
Account.jsx, Admin.jsx, ui.jsx, Editor.jsx, RecipeReviews.jsx, server/src/routes/mysql-api.js, server/src/db/session-store.js, server/database/. New reset pages and mail modules are part of this phase.

**Dependencies**  
Upgrade phase 1. A mail provider or local mail inbox is required for delivery checks.

**Done when**  
A user can request and use a reset link, expired or reused links fail clearly, existing sessions are revoked, and form errors are understandable with a screen reader.

## Upgrade phase 10 — Filipino and English language support

**Implementation status:** complete for the documented local scope. See [the phase 10 review](testing/upgrade-10-review.md) for verification, migration details, and explicit human release checks.

**Goal**  
Make navigation and cooking guidance understandable in the user's chosen language.

**Deliverables**

- Extract interface messages, validation text, empty states, and cooking controls into English and Filipino dictionaries.
- Add a language control and remember the preference.
- Update document language and mark recipe content or passages in another language.
- Keep canonical ingredient IDs stable while displaying translated labels and continuing to match aliases.
- Add optional author-provided recipe translations with explicit original-language attribution.
- Keep the original recipe available when translation is missing and show a clear fallback.
- Identify translations that need review after the original recipe changes.
- Check long labels, focus, reading order, locale-sensitive formatting, and screen reader pronunciation.

**Main existing files**  
client/src/main.jsx, App.jsx, Layout.jsx, pages and components with visible text, server validation responses, ingredient and recipe repositories, server/database/.

**Dependencies**  
Upgrade phases 5, 7, and 9 establish the content and messages to translate. Human review of Filipino wording is needed.

**Done when**  
Both languages cover the main journeys, missing translations have a usable fallback, and changing language preserves pantry, search, and account state.

## Upgrade phase 11 — Performance and complete accessibility verification

**Goal**  
Measure and improve the completed feature set, then validate complete user journeys.

**Deliverables**

- Re-measure the same pages and conditions recorded in phase 1.
- Split editor and admin code from the initial visitor bundle using route-level loading.
- Make the hero image discoverable earlier, preserve image dimensions, and lazy-load suitable images below the initial screen.
- Add paginated recipe summaries for Browse, Find, and other listing consumers while fetching full recipe details when needed.
- Search and sort the full eligible collection on the server before pagination. Update the current client-side Browse filter together with this API change.
- Retain total counts, stable ordering, matching details, and search-event deduplication across pages.
- Review expensive database queries and indexes using measured results.
- Run automated accessibility checks alongside manual keyboard, screen reader, zoom, reduced-motion, and touch checks.
- Include member and admin authentication, upload, recovery, collections, print/copy, timers, and both languages.
- Conduct participant tasks with assistive-technology users where possible. Record task completion, errors, and feedback with consent.

Use WCAG 2.2 AA as the conformance target across all applicable criteria. Include text contrast of 4.5:1, or 3:1 for qualifying large text, and applicable 3:1 non-text contrast. Check text resizing to 200%, reflow at 320 CSS pixels, keyboard access, visible and unobscured focus, text spacing, errors, status messages, and language identification. Aim for 44-by-44 CSS-pixel common controls while checking AA's 24-by-24 minimum and its exceptions. Preserve paste and password-manager support. [W3C WCAG 2.2 Quick Reference](https://www.w3.org/WAI/WCAG22/quickref/)

Target good Core Web Vitals at the 75th percentile after deployment: LCP at most 2.5 seconds, INP at most 200 milliseconds, and CLS at most 0.1. Local throttled measurements help diagnose problems. Field data requires actual traffic and time to accumulate. [web.dev Web Vitals](https://web.dev/articles/vitals)

**Main existing files**  
App.jsx, Home.jsx, lib/api.js, hooks/useResource.js, Browse.jsx, Find.jsx, server/src/routes/mysql-api.js, server/src/data/, client/e2e/, testing/.

**Dependencies**  
Upgrade phases 2–10.

**Done when**  
Relevant regression checks pass, observed accessibility barriers are fixed or explicitly recorded, measured performance improvements are documented, and the report states exactly which browsers, assistive technologies, routes, and criteria were evaluated. A complete conformance claim requires a full evaluation.

## Upgrade phase 12 — Production launch and original Phase 13

**Goal**  
Publish the upgraded app with durable data, uploads, recovery email, and verified production behavior.

**Deliverables**

- Recheck current hosting options and pricing. Choose frontend, Express, MySQL, media, and email services.
- Configure production environment variables, verified database TLS, connection limits, listening host, HTTPS, trusted proxy, origins, and cookie behavior.
- Replace the production startup blocker with appropriate production validation.
- Apply schema and migrations, import intended recipe data, and provision administrator access through the established account process.
- Verify image durability, email delivery, both session cookies, reports, and persistence across service restarts.
- Add database backup/restore instructions, error monitoring, health checks, and a rollback procedure.
- Prepare page metadata, canonical URLs, public recipe discovery, sitemap and robots configuration.
- Verify how public recipe content is rendered for search crawlers and link previews. Add prerendering or server rendering if the chosen deployment requires it.
- Submit the verified public domain to Search Console and request indexing.
- Publish an accessibility statement describing tested scope, known limitations, and a way to report barriers.
- Collect real-user performance measurements once traffic is available and address remaining issues.

**Main existing files**  
server/src/index.js, app.js, db/pool.js, .env.example, client/vite.config.js, client/index.html, App.jsx, README.md, read.md, and provider-specific configuration added during the phase.

**Dependencies**  
Upgrade phase 11 plus hosting accounts, service credentials, and domain ownership where a custom domain is used.

**Done when**  
The public URL works over HTTPS, core member/admin journeys pass on the deployed site, data and images survive restarts, recovery email arrives, backups can be restored, and launch checks are documented. Search indexing and rankings depend on the search engine.

## How each phase will be delivered

1. State the goal and the current behavior being improved.
2. Identify the exact existing files and any proposed new files or migrations.
3. Implement the feature through its normal UI and API entry points.
4. Provide commands that use npm.cmd for this Windows environment.
5. Explain database migrations or external service setup when needed.
6. Verify affected behavior, permissions, accessibility, and relevant regressions.
7. Record what passed and what remains unverified.
8. Summarize the result and wait for “next” before starting another phase.

## Coverage of the original suggestions

| Suggestion | Upgrade phases |
|---|---|
| Clearer pantry matches and missing ingredients | 2 |
| Shopping list, edit/remove, copy, print | 3 |
| Recipe stories, authors, regional variations, serving suggestions | 5 |
| Browse result count, selection, mobile preview, useful collections | 4 |
| Real photos, photo-free publishing, appropriate alternatives | 4, 6 |
| Cooking text controls, step ingredients, timer, navigation | 7 |
| Personal saved collections | 8 |
| Form errors and account recovery | 1, 9 |
| Keyboard, screen readers, dynamic announcements, contrast, zoom, motion | 1 and every feature phase, verified comprehensively in 11 |
| Filipino/English interface and author translations | 10 |
| Responsive images, faster hero, code splitting, paginated APIs | 6, 11 |
| Lighthouse diagnostics and real-user performance | 1, 11, 12 |
| Hosting, SEO, public availability | 12 |

