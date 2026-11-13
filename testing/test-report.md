# Ulamify Phase 12 test report

Verified on 13 November 2026, Asia/Taipei.

The final run passed 14 API, unit and database tests and 20 browser executions. The case tables contain 43 verified automated rows and four optional participant tasks awaiting execution. Several case rows share an automated test as their evidence.

The API suite includes seven isolated unit/memory-adapter tests and seven MySQL integration tests. The browser suite contains ten scenarios, each executed in desktop and mobile emulation. The production client build succeeded.

## Environment and method

- Workspace `C:\ulamify`, Windows, Node.js v26.13.0, MySQL Community Server 8.0.46.
- Playwright 1.65.0 using installed Microsoft Edge with Chromium.
- Desktop viewport 1440 × 1000. Mobile emulation viewport 390 × 844.
- The browser server runs separately on port 5317 and uses the configured local MySQL database.
- Registration, ownership, persistence, CRUD, reports and moderation use real API/database operations. Loading, outage, empty-response, expired-session and rendering scenarios use controlled browser API responses.
- API and browser fixtures are removed by their cleanup blocks. Search events from the browser pantry flow remain as local analytics activity.
- Seed cook profiles and any earlier local test accounts affect dashboard totals. The tests check defined invariants against the current dataset.
- The local HTTP run verifies HttpOnly/SameSite cookies. HTTPS and hosted deployment settings are checked during Phase 13.
- Automated focus, labels and responsive checks provide interaction evidence. Optional participant tasks below collect human usability observations.
- Browser runtime was 130.1 seconds, including deliberate network gates and request-quota reset waits. Use participant measurements for human task-completion time.

## Commands

Run from `C:\ulamify` with MySQL running and `server/.env` configured.

```powershell
npm.cmd run test:api
npm.cmd run test:e2e
```

`npm.cmd test` also runs the server suite, with database tests skipped unless RUN_MYSQL_TESTS is enabled. The test:api command enables all database tests.

`npm.cmd run test:e2e` builds the client, runs both browser projects and writes `test-results/browser-results.json`. A captured copy of this run is saved alongside this report.

## Cases

### Functional

| ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| F01 | Database health | GET /api/health with MySQL running. | HTTP 200 and MySQL connected. | Returned 200 with storage=mysql and database=connected. | Passed |
| F02 | Register an account | Submit a new username, email, display name and password. | Account is stored and the user is signed in. | Returned 201 with the submitted username and role=user. | Passed |
| F03 | Duplicate username | Register the same username with a different email. | Registration is rejected. | Returned HTTP 409. | Passed |
| F04 | Login and logout | Log in with valid credentials, log out, then request the current user. | Login succeeds and logout invalidates the session. | Login returned 200; the logged-out cookie returned no current user. | Passed |
| F05 | Restart persistence | Create an account, recipe and favorite; recreate Express and its pool. | Stored records and a valid session survive restart. | The original cookie still identified the user; recipe and favorite were readable. | Passed |
| F06 | Recipe creation and editing | Publish a recipe and change its category, quantities and ordered steps. | All submitted fields are saved together. | Created with 201; editing returned 200 with the new fields and ordered steps. | Passed |
| F07 | Recipe deletion | Delete an owned recipe and inspect its dependent rows. | Recipe, ingredients, steps, reviews and favorites are removed. | Detail returned 404; dependent row counts were zero. | Passed |
| F08 | Autocomplete and aliases | Search a database alias and submit manok, bawang and garlic cloves. | Suggestions use canonical names and duplicate aliases count once. | Autocomplete returned garlic; adobo counted two distinct matching ingredients. | Passed |
| F09 | Percentage and missing list | Search adobo with chicken and garlic. | Two of six ingredients match, with four missing. | Returned 33%; missing soy sauce, vinegar, bay leaves and pepper. | Passed |
| F10 | Matching rank and filters | Apply Vegetables, a cost limit and a time limit; sort pantry matches. | Every result meets the limits and match scores descend. | API bounds and descending scores passed; browser filters hid chicken adobo. | Passed |
| F11 | Private saved recipes | Save a recipe twice and read each user's collection. | One favorite exists in the saving user's collection. | Saving user's collection contained one row; the other user's collection was empty. | Passed |
| F12 | Review lifecycle | Create a review, edit 4 stars to 3, then delete it. | Text and rating update and deletion removes the review. | API updates/deletion succeeded; both browser layouts displayed the edited and removed states. | Passed |
| F13 | One review per member | Send two simultaneous review submissions for the same user and recipe. | Exactly one submission succeeds. | Concurrent responses were 201 and 409. | Passed |
| F14 | Trusted threshold | Compare four ratings, five at 4.0 and 25 averaging 3.96. | Only five or more ratings with true average >=4.0 qualify. | Four ratings were untrusted; five at 4.0 trusted; displayed 4.0 from 3.96 untrusted. | Passed |
| F15 | Trusted after deletion | Delete a review from a qualifying five-review recipe. | The badge disappears when only four ratings remain. | Rating count became 4 and trusted=false. | Passed |
| F16 | Public profile and editing | Edit the signed-in cook's bio, location and display name. | Public details update while credentials stay private. | Profile API and browser edits persisted; public response omitted email. | Passed |
| F17 | Recipe and review reports | Report a recipe and a review from a member account. | Reports enter the private moderation queue. | Both targets accepted reports; the queue included their saved excerpts. | Passed |
| F18 | Moderation decisions | Remove a reported review, dismiss a recipe report and replay a decision. | Removal/dismissal is saved and a safe retry keeps the decision. | Identical concurrent decisions returned 200; review disappeared and dismissed recipe stayed available. | Passed |
| F19 | Ban and unban | Ban a member, try its session/login, then unban and log in. | Ban revokes sessions and blocks login; unban permits a fresh login. | Old session returned no user; banned login 403; unbanned login 200. | Passed |
| F20 | Search logging | Replay a search event concurrently, then sort/filter results. | One stored event per ID; ingredient aliases do not inflate counts. | Concurrent writes returned 201/200; canonical entries were chicken and garlic; UI kept one event ID. | Passed |
| F21 | Dashboard analytics | Request totals, rankings and budget/time picks, then reload filtered Community. | Ranked dishes have >=5 reviews and picks meet both limits. | Ranking and filter assertions passed; dashboard retained applied limits after reload. | Passed |
| F22 | Unavailable database | Simulate a disconnected database and call health. | Service reports database unavailability. | Health returned HTTP 503. | Passed |

### Security

| ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| S01 | Authentication required | Submit recipe/review writes without a login cookie. | Protected operations are rejected. | Returned HTTP 401. | Passed |
| S02 | Recipe ownership and author spoofing | Send another user's authorId and try changing its recipe. | Session determines authorship; nonowners cannot edit/delete. | Forged authorId was ignored and nonowner mutations returned 403. | Passed |
| S03 | Admin permissions and role spoofing | Register with role=admin and call admin endpoints as a member. | Signup remains a member and admin routes stay protected. | Registration returned role=user; member requests to admin endpoints returned 403. | Passed |
| S04 | Review permissions | Rate your own dish, edit another user's review and edit as an admin. | Self-rating and unauthorized editing are rejected. | All three forbidden operations returned 403; permitted author/admin deletion succeeded. | Passed |
| S05 | Origin protection | Send logout with an absent or untrusted Origin using a valid cookie. | Requests are rejected and the valid session is preserved. | Both requests returned 403; original cookie still identified the user. | Passed |
| S06 | Password storage and privacy | Inspect the test account's stored hash and public signup response. | Password is hashed and private credentials are excluded. | bcrypt cost-12 hash matched the password; public response omitted email and hash. | Passed |
| S07 | Session cookies | Inspect cookie flags, alter its signature and rotate it with login. | HttpOnly/SameSite are present; tampered and old cookies fail. | HttpOnly, SameSite=Lax and Path=/ present; tampered and rotated-out cookies returned no user. | Passed |
| S08 | Input validation | Send malformed JSON, a >100KB body and out-of-range/fractional ratings. | Invalid input is rejected before storing a review/recipe. | Malformed JSON 400; oversized body 413; invalid ratings 400. | Passed |
| S09 | SQL input treated literally | Search with an SQL-injection string and store it inside a title. | Input does not change query structure or the stored text. | Injection searches returned empty lists; the title was read back unchanged. | Passed |
| S10 | XSS rendering | Return HTML-like text in a recipe title and description. | The browser shows literal text and executes no handler. | No injected img element appeared and window.ulamifyXss stayed undefined. | Passed |
| S11 | Report privacy and immutable decisions | Read a public recipe and try changing a resolved report's decision. | Public data omits reports and conflicting decisions fail. | Public recipe had no reports field; a conflicting decision returned 409. | Passed |
| S12 | Request limits and secret files | Exhaust the API request quota and request /.env. | Quota produces 429; responses do not expose database secrets. | Returned 429 with positive Retry-After; /.env response did not contain DB_PASSWORD. | Passed |

### Automated usability

| ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| U01 | Loading feedback | Delay homepage or favorites responses. | Loading appears without a premature empty collection. | Loading status was visible; empty-shelf heading stayed absent until completion. | Passed |
| U02 | Error recovery | Return a temporary 503, restore service, then select Try again. | The error is readable and retry displays data. | Outage message appeared; retry restored recipe and collection states. | Passed |
| U03 | Empty and limited states | Return an empty recipe list and choose dashboard limits with no matches. | The interface explains the empty result. | Homepage first-dish prompt and dashboard no-results message appeared. | Passed |
| U04 | Responsive layout | Run principal flows at 1440x1000 and 390x844. | Content fits both tested viewport widths. | No horizontal overflow in tested home, finder, dashboard, moderation and long-text views. | Passed |
| U05 | Keyboard access | Activate the skip link, use the mobile menu/Escape and submit login with keys. | Main receives focus; menu closes and restores focus; labeled fields accept input. | Skip/menu focus assertions passed; keyboard submission produced the expected login error. | Passed |
| U06 | Cancel destructive actions | Cancel a review or recipe deletion dialog. | Content remains available until deletion is confirmed. | Review stayed visible after Cancel; recipe deletion dialog closed without removing the recipe. | Passed |
| U07 | Browser drafts | Load an older malformed draft, save it, reload, then save/reload an edit draft. | The editor stays usable and restores valid saved fields. | Older draft recovered with defaults; new and editing draft titles restored. | Passed |
| U08 | Late session lookup | Complete login before an older signed-out lookup returns. | The successful login remains active. | My recipes stayed visible after the delayed lookup completed. | Passed |
| U09 | Expired session and rate feedback | Return protected 401 and a plain-text 429 response. | Stale account controls clear and the limit error is understandable. | Login control reappeared after 401; 429 displayed a wait-and-retry message. | Passed |

### Optional participant tasks

| ID | Feature | Steps | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| UAT01 | Optional first-time pantry task | Ask a participant to enter available ingredients and choose a dish without coaching. | Record task completion, elapsed time, mistakes and assistance. | No participant session has been conducted. | Not performed |
| UAT02 | Optional match comprehension | Ask a participant to explain a 33% match and the missing list. | Record whether the explanation matches the interface's meaning. | No participant session has been conducted. | Not performed |
| UAT03 | Optional contribution task | Ask a participant to publish and revise a recipe, then discuss confusing steps. | Record completion and participant feedback. | No participant session has been conducted. | Not performed |
| UAT04 | Optional physical-phone review | Ask a participant to read and operate the site on their own phone. | Record readability, touch interaction and device/browser details. | Physical-phone participant testing has not been conducted. | Not performed |

## Evidence map

Passed status is based on the named assertions in the files below and the saved reports.

| Test file | Case IDs |
| --- | --- |
| [server/test/dashboard.test.js](C:/ulamify/server/test/dashboard.test.js) | F21 |
| [server/test/moderation.test.js](C:/ulamify/server/test/moderation.test.js) | F11, F16, F17, F18, F19, S03, S11 |
| [server/test/mysql.test.js](C:/ulamify/server/test/mysql.test.js) | F01, F02, F03, F04, F05, F22, S01, S03 |
| [server/test/recipe-crud.test.js](C:/ulamify/server/test/recipe-crud.test.js) | F06, F07, S02 |
| [server/test/reviews.test.js](C:/ulamify/server/test/reviews.test.js) | F12, F13, F14, F15, S01, S04, S08 |
| [server/test/search.test.js](C:/ulamify/server/test/search.test.js) | F08, F09, F10, F20 |
| [server/test/security.test.js](C:/ulamify/server/test/security.test.js) | S05, S06, S07, S08, S09, S10, S12 |
| [client/e2e/dashboard.spec.js](C:/ulamify/client/e2e/dashboard.spec.js) | F21, U03, U04 |
| [client/e2e/flows.spec.js](C:/ulamify/client/e2e/flows.spec.js) | F02, F04, F06, F07, F09, F10, F11, F12, F20, U04, U06 |
| [client/e2e/integration.spec.js](C:/ulamify/client/e2e/integration.spec.js) | U01, U02, U03, U07, U08, U09 |
| [client/e2e/moderation.spec.js](C:/ulamify/client/e2e/moderation.spec.js) | F16, F17, F18, F19, U04 |
| [client/e2e/security-usability.spec.js](C:/ulamify/client/e2e/security-usability.spec.js) | S10, U04, U05 |

Saved results are [api.tap](C:/ulamify/testing/results/api.tap) and [browser-results.json](C:/ulamify/testing/results/browser-results.json). The CSV table is [test-cases.csv](C:/ulamify/testing/test-cases.csv).

## Issues found and corrected

The first new mobile security/usability checks exposed long text overflowing the recipe layout and the menu failing to restore keyboard focus after Escape. The UI now wraps long content and restores the dialog trigger's focus when appropriate. Four focused browser checks passed after the fixes, followed by the final 20-test browser run with zero failures, skips or flaky outcomes.

The MySQL test runner is named run-mysql-checks.js so Node does not discover the runner itself as a test. The API evidence contains 14 actual tests.

## Repeating the run

1. Start MySQL and run `npm.cmd run db:check -w server`.
2. Run both commands above. A database access failure usually means DB credentials or the service need checking.
3. A 5317 port conflict means another process is using the isolated browser-test port.
4. The browser tests wait when the real request quota is low. Give that window time to reset.
5. On failure, inspect the browser error and retained trace under test-results. Open a trace with `npx.cmd playwright show-trace <trace-path>`.
6. Keep secrets in the ignored .env file. Use fixture accounts for tests, and review the fresh results before updating this dated table.

## Participant records

For each optional task record the participant code, device/browser, completion outcome, elapsed time, mistakes, assistance and comments. Fill the four Not performed rows from those observations when participants complete them.
