# Upgrade phase 11 — Performance and accessibility review

## Scope and completion

Improve loading and discovery across the completed application, verify the affected journeys, and record the limits of the evaluation. Implementation and automated verification are complete for the documented local scope. Human accessibility release checks remain explicitly pending below. This report does not claim full WCAG conformance.

## Changes

- Editor, Admin, Cooking, Recovery, ShoppingList and Credits load in separate route chunks. Shared providers and protected-route checks remain in place; a loading state appears while a chunk loads.
- The Express-served home HTML preloads the responsive WebP hero selected from the same eight recent recipes used by Home. Images keep their dimensions and appropriate below-screen lazy loading. Hashed build assets receive immutable caching; API responses remain private/no-store.
- Browse, Find, Home, profiles, My Recipes and Saved use bounded summaries. Community dashboard cards also use summaries. Ingredients with quantities, steps, notes and reviews are fetched only for a selected recipe or an action needing them.
- Browse searches the database after a 250 ms typing pause. It searches the complete eligible set before slicing pages. Selecting a result still opens the preview; typing never selects a recipe automatically.
- SQL applies ingredient matching, category, cost/time limits, author, saved collection, text search and ordering before pagination. Exact totals, stable ID tie-breakers and missing ingredient names remain available. Page changes do not create extra pantry-search events. Changing the pantry or filters resets the page.
- Pagination supports keyboard activation, result-heading focus, browser history and narrow screens. Saved counts describe the complete shelf/collection rather than just the visible page.
- Shopping-list actions fetch complete quantities on demand. A failed recipe fetch now reports the connection/API problem and supports retry without changing the shopping list.
- The enlarged-text audit exposed overflow in both public and admin headers. Header controls/branding now wrap with content-sized height. Shared small text, form labels and buttons use relative line heights so increased text does not overlap adjacent lines.
- Translation summaries use the existing source-hash freshness marker. Saving a changed original invalidates its old translation inside the recipe transaction. A one-time reconciliation script handles pre-existing stale hashes without loading full recipes for every listing.

## Files

| Area | Main files |
|---|---|
| Routes/loading | `client/src/App.jsx`, `client/src/hooks/useResource.js`, `useDebouncedValue.js` |
| Lists and interaction | `client/src/components/RecipePagination.jsx`, `RecipeRow.jsx`, `SavedCollections.jsx`, `ShoppingListButton.jsx` |
| Pages | `client/src/pages/Home.jsx`, `Browse.jsx`, `Find.jsx`, `Personal.jsx` |
| Shared state/language | `client/src/context/AppContext.jsx`, `client/src/lib/recipeTranslation.js`, `formLanguage.js` |
| Database/API | `server/src/data/recipe-list.js`, `dashboard.js`, `mysql-store.js`, `server/src/routes/mysql-api.js` |
| HTML and assets | `server/src/app.js`, `server/src/services/hero-preload.js` |
| Existing translation data | `server/scripts/prepare-recipe-summaries.js`, `server/package.json` |
| Tests/evidence | `server/test/recipe-list.test.js`, updated dashboard test and browser fixtures, `client/e2e/performance-accessibility.spec.js`, `testing/upgrade-11-*.mjs`, `testing/results/upgrade-11-*.json` |

## API contract and compatibility

`GET /api/recipe-summaries` returns `{items, page, pageSize, total, totalPages}` inside the existing `{success, data}` envelope. Defaults: page 1, 12 items, recent order. Maximum page size is 48. Existing filter names remain supported, with `language=en|fil`, `authorId`, `scope=public|mine|favorites`, and private `collectionId` added. Mine/favorites require a member session; a collection must belong to that member. An out-of-range positive page clamps to the last valid page. An empty set returns page 1 and zero total pages.

`GET /api/favorite-ids` returns authenticated favorite identities only, such as `[{id: "..."}]`. `GET /api/users/:id?profile=1` returns public profile fields and a recipe count. Profile recipes are requested separately through summaries. Legacy full-array endpoints remain compatible for existing integrations; the current client no longer uses them for lists.

Summary translations contain title/description and freshness, not translated instructions. Original/translated ingredient identity and matching remain unchanged. Invalidated hashes are conservatively stale until the author reviews the translation; reverting an original does not silently approve it again. Run reconciliation after importing legacy data or making direct SQL edits that bypass application writes.

## Performance evidence

Main visitor JavaScript decreased from the recorded Vite output of approximately **442.2 KB to 395.6 KB** (about 10.5%). Editor/Admin and four secondary routes are separate chunks, verified absent from the initial home script requests. Gzip figures in build output are size estimates; the local Express server does not automatically serve those estimates as compressed transfer sizes.

| Home width (CSS px) | Phase 11 resource bytes, KB before → after | Local LCP sample, ms before → after | Historical Phase 1 resource bytes, KB |
|---|---|---|---|
| 1440 | 1206.1 → 1143.1 | 416 → 412 | 1348.3 |
| 390 | 773.7 → 710.8 | 148 → 156 | 1348.3 |
| 320 | 667.3 → 604.3 | 144 → 144 | 1348.3 |

Home resource bytes dropped by approximately 62.9 KB per cold context in this run. Local LCP stayed roughly similar (including one slightly slower mobile sample); these measurements do not establish a latency improvement. Phase 1 figures provide historical context across all intervening upgrades, not an isolated Phase 11 comparison.

Raw records: [Phase 11 before](results/upgrade-11-before.json), [after](results/upgrade-11-after.json), and [historical Phase 1](results/upgrade-1-after.json).

The layout/timing script repeats Phase 1's route set and conditions: local production-built client served by Express; unthrottled Edge; 900 CSS pixel height; 1440, 390 and 320 CSS pixel widths; reduced motion; fresh context for each width. Later routes may use cached assets. Test-only CSP bypass allows text-spacing overrides. It uses a temporary account/recipe and cleans them up. Phase 1's historical measurements are retained, but later image handling, recipe data, browser patch versions and machine state differ. Compare byte counts and timing samples with those limitations.

These local single-run timing samples are diagnostic. The recorded shift sum is not session-window CLS, and individual event-duration samples are not field INP. Deployment must collect real-user data before assessing 75th-percentile LCP, INP and CLS. [Web Vitals guidance](https://web.dev/articles/vitals)

### Query and index review

[Database evidence](results/upgrade-11-data.json) uses 250 temporary recipes with four long steps each, plus the database's other recipes. A complete JSON array of those fixture recipes was 1,687,791 bytes; a 12-item summary response was about 7.9 KB (about 9.3 KB with match details). This compares a complete collection with one page, not equivalent response sizes. Fetching all pages still costs more than one page. Temporary fixtures were removed.

Three warmed serial list timings per query were approximately 4.5–13.1 ms on this machine. This is not a concurrent production load test. Plans show primary/foreign-key lookups and ingredient/favorite indexes. The ratings aggregate is materialized and some scans remain. Contains-text search (`%term%`) and aggregate ranking need scale testing with realistic production data; pagination bounds returned data, not all database work.

No new index was justified by these small diagnostic measurements, so no schema privileges were expanded or speculative indexes added. The app account cannot EXPLAIN the named view without SHOW VIEW. For plan inspection only, the measurement script expands the exact ratings-view definition inline; actual timings execute the real application query. This plan limitation is recorded as `expandedView: true` in the evidence.

## Verification

Windows, headless **Microsoft Edge 158.0.4370.45** (Chromium), local MySQL and production-built assets. Runs were serial to avoid Windows memory pressure. [Compact verification record](results/upgrade-11-verification.json).

| Check | Recorded result |
|---|---|
| Production build | Passed; main visitor JavaScript approximately 395.6 KB |
| Full API suite | 22 passed; none failed/skipped |
| Full desktop/mobile browser regression | 84 passed; none failed/flaky/skipped; 8.4 minutes |
| Shopping/error refinement follow-up | 20 passed, including the two newly added desktop/mobile failure-and-retry cases |
| Final header/line-height keyboard/bilingual follow-up | 24 passed; none failed/flaky/skipped |
| Original route/width audit on final build | 33 passed; no horizontal/text-spacing overflow, clipped hero action or missing/duplicate h1 in the sampled pages; keyboard assertions passed |
| Axe full scan after wrapping fixes | 76 scans; zero rule violations; 20 enlarged-text/forced-colors mode checks passed |
| Final header/line-height accessibility follow-up | 24 scans; zero rule violations; 20 mode checks passed, including root 32px text, sampled line-height checks and forced-colors outline checks |

The full browser regression precedes the final narrow CSS adjustments; affected keyboard, bilingual and list journeys were rerun on the final build rather than claiming a second complete-suite run. The full axe scan similarly precedes the final header-height and recipe-summary line-height refinements; the affected routes were rechecked in the 24-scan follow-up. See [full browser evidence](results/upgrade-11-browser.json), [shopping follow-up](results/upgrade-11-browser-followup.json), [final layout follow-up](results/upgrade-11-browser-layout.json), [axe results](results/upgrade-11-accessibility.json), and [final header checks](results/upgrade-11-accessibility-headers.json).

Axe also returned **incomplete** findings requiring human judgment: 20 hero-contrast node instances and eight symbol-button label/name instances in the full scan; four symbol-button instances recur in the focused follow-up. These are not counted as passes. The plus/close controls have descriptive ARIA names, but their symbol interpretation and the hero background contrast still need contextual review. No rules were disabled to obtain a pass.

The audit includes Home, Browse, Find, Community, recipe and cooking pages, member login/registration, recovery/reset landing states, administrator sign-in, Shopping List, Saved, My Recipes, editor/upload error, profile, admin overview, and the create-collection dialog. It scans English and Filipino at 1440 and 320 pixels, using axe rules tagged `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, and `wcag22aa`. Only implemented axe rules are covered by these tags.

Browser regressions additionally cover real MySQL recipe CRUD, uploads, member/admin sessions, reports/bans, local email recovery, matching, saved collections, bilingual journeys and timer deadlines. Shopping copy uses a clipboard stub; print uses a stubbed print call plus print-media CSS emulation. These do not verify native clipboard permission prompts, a real print dialog or physical paper output. Mobile tests use Edge's Chromium engine with emulated viewport/touch settings; they do not run iOS Safari.

## Accessibility coverage and human checks

The target remains WCAG 2.2 AA. The table identifies partial evidence and outstanding evaluation, not a criterion-by-criterion conformance declaration. [W3C reference](https://www.w3.org/WAI/WCAG22/quickref/)

| Criteria/area | Evidence and remaining work |
|---|---|
| 1.1.1 alternatives; 1.3.1 relationships | Axe checks labels/structure and tests cover supplied photo descriptions. A person must judge whether each meaningful image's alternative conveys its purpose. |
| 1.3.2 reading order | DOM/source review and keyboard flow checks; verify spoken order with a screen reader. |
| 1.3.4 orientation | Narrow emulated layouts tested; physical landscape/orientation changes remain untested. |
| 1.4.3 text contrast; 1.4.11 control contrast | Axe checks supported backgrounds. Photo/gradient hero contrast needs a human check across intended imagery. Forced-colors emulation checks a sample focused control per tested page. |
| 1.4.4 text resizing | Root font-size 200% override on Browse, Find, editor, shopping and admin. Fixed-pixel text is not fully resized by that override. Real browser 200% zoom/text-only scaling remains required. |
| 1.4.10 reflow | Automated no-horizontal-overflow checks at 320 CSS pixels. Real browser zoom and long personalized content require human verification. |
| 1.4.12 text spacing | Script overrides line/letter/word/paragraph spacing across the original 11-route set at three widths. It checks overflow/hero clipping, not every possible text overlap. |
| 2.1.1 keyboard; 2.1.2 traps | Skip link, form order, mobile menu/dialog Escape and return focus, result selection/pagination, cooking and timer controls tested. Full human keyboard traversal remains required. |
| 2.4.2 titles; 2.4.3 focus order; 2.4.6 labels | Route titles, headings, form and selected-preview focus tested in the listed journeys. |
| 2.4.7 visible focus; 2.4.11 unobscured focus | CSS/source review and forced-colors sample checks. A person must inspect each control at zoom, including bottom/top edges and open overlays. |
| 2.5.3 label in name | Axe marks some plus/close symbol buttons for human review. Their textual ARIA names describe the action; symbols must be judged in context. |
| 2.5.8 target size | Shared controls generally use 44–48 pixel minimum heights. Small checkboxes/inline links and spacing/inline exceptions need a complete pointer-target review. |
| 3.1.1/3.1.2 languages | Document and original/translated passage tags tested; installed English/Filipino voices and pronunciation are untested. Fluent Filipino proofreading is also pending. |
| 3.3.1/3.3.2/3.3.3 errors | Linked summaries/field errors, retained values, upload/recovery failures and retry journeys tested. |
| 3.3.8 authentication | Password autocomplete attributes and absence of paste restrictions reviewed/tested. Actual password-manager filling and recovery usability need a human check. |
| 4.1.2 controls; 4.1.3 status | Axe plus dialog, live-status, timer and error source checks. Actual announcements, repeated-result noise and speech timing require assistive-technology testing. |
| Motion | Reduced-motion styles and media-query behavior tested. This does not itself evaluate every applicable WCAG animation/flashing criterion. |

Before a public accessibility claim, run these tasks with NVDA + Edge on Windows and, where available, VoiceOver + Safari and a physical Android/iOS device. Record browser/AT versions, language/voice, zoom, result and any barrier. No screen reader or participant session was performed in this phase, and no participant results are invented.

1. Reach Find using the skip link; add `bawang`; hear the ingredient feedback and result count; change a page and return from missing quantities without losing context.
2. Search Browse, select a dish, hear the preview heading, then return to the selected result. Repeat in Filipino with English original content.
3. Register with invalid values, follow each error link, use a password manager/paste, request a reset, then complete the reset from a real delivered message during deployment checks.
4. Save and organize recipes; create/rename/delete a collection; hear result updates and confirmation without repeated announcements.
5. Publish a photo or photo-free recipe; recover from an invalid upload and inspect meaningful descriptions. Use every control at 200%/400% browser zoom.
6. Cook through steps, enlarge instructions, pause/cancel a timer and review expiry announcements. Verify physical-device touch targets and orientation.
7. Review an admin report and account decision with keyboard/AT, including long names/reasons, forced colors and enlarged text.
8. Copy the shopping list through a real permission prompt and print or export it through the real browser print dialog.

Invite assistive-technology users for these tasks only with their consent. Record task completion, errors and voluntary feedback; keep identifying information out of the public repository.

## Commands and local checks

From `C:\ulamify`, run one verification job at a time:

```powershell
npm.cmd run build
npm.cmd run test:api -- --test-concurrency=1
npx.cmd playwright test --workers=1
node testing/upgrade-11-check.mjs
node testing/upgrade-11-accessibility.mjs
node testing/upgrade-11-data-check.mjs
```

The audit scripts use local MySQL and temporary records. They need free ports 5489 and 5490; browser regressions start their own server on 5317 and use Mailpit on 8025. Stop an earlier test instance before rerunning that job. Do not stop the normal development app on 5173/5000 just to run these isolated checks. For Windows allocation failures, close unused applications and run one job at a time. A temporary `$env:NODE_OPTIONS='--max-old-space-size=384'` was used for the regression runner.

Existing imported translation data can be reconciled once with:

```powershell
npm.cmd run db:summary-cache -w server
```

This uses the application's data permissions; it needs no root password or new table. It was already run for this local database. Direct SQL edits/imports should be followed by reconciliation before relying on translated-title search.

Manual smoke check: open Browse, search for a dish, confirm the list appears before the preview, select it, and open the full recipe. With over 12 eligible recipes, use Next/Previous and confirm totals stay the same. In Find, change filters/pantry from page 2 and confirm the list returns to page 1. In Saved, confirm counts cover the whole collection and quantities enter the shopping list only after the action succeeds.

## Deployment and security limits

- Member/admin authentication, owner-only writes, collection ownership, origin checks, prepared values, SQL filter/order allowlists and request limits remain enforced. No authorization depends on the browser language or pagination.
- Summary responses exclude reviews, steps and other detail fields. Public profiles expose only the existing public identity fields. Favorite identities and private collection scopes require authentication. API responses remain no-store.
- Environment files and credentials remain outside Git. Test records, imported data and queries never require adding app-account DDL privileges.
- The home preload currently applies when Express serves the built HTML. Vite development and a separately hosted static frontend need equivalent hosting integration in Phase 12. Include the bundled image metadata when packaging the backend. A recipe published between HTML and API requests may change the selected hero.
- Home intentionally considers only the latest eight recipes: its feature is the lowest-cost photographed dish within that bounded set, with a photo-free fallback. It is not a global cheapest-recipe query.
- Public hosting, verified production database TLS/cookies/proxy configuration, real email delivery, SEO, backup/restore, multi-browser/assistive-technology testing and field performance remain release work. Phase 12 has not started.
- No commit, push, merge or deployment was performed during this continuation.
