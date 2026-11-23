# Upgrade phase 9 — Accessible forms and password recovery

## Delivered locally

Member and administrator sign-in now link to their own recovery pages. Members use `/forgot-password` and `/reset-password`; administrators use `/admin/forgot-password` and `/admin/reset-password`. Recovery does not sign anyone in automatically. A successful reset leads back to the appropriate login area, preserving separate member and desk cookies.

Reusable Form, InputField, FieldError and FormError behavior connects validation messages to their fields. The focusable error summary links to the affected inputs and preserves entered values. Both helper text and error text are included in aria-describedby. Native required/type/pattern/range/length constraints produce the same summary flow as API errors. Password confirmation errors name the confirmation field. Password managers and paste remain available.

The forms updated include member registration/login, admin login and moderation decisions, recipe editing, reviews, reports, profile editing, collection names/memberships and the new recovery screens. Dynamic recipe fields have names corresponding to API validation paths. Removing ingredient or step rows clears errors whose old indexes would be misleading. Duplicate collection names and duplicate canonical ingredients also return field-specific API errors. Search/filter forms keep native behavior. The photo input exposes upload errors through its description.

## Local email inbox

Mailpit v1.34.0 runs only on `127.0.0.1`: SMTP port 1025 and browser inbox port 8025. It catches emails locally; this does **not** deliver messages to Gmail or another real mailbox. Its allowed-host list limits DNS-rebinding access. Remote email CSS/fonts are blocked, and no SMTP relay is configured by this project.

`npm.cmd run dev` now starts the server, Vite and the local inbox together. The one-time portable binary setup is:

```powershell
npm.cmd run mail:setup -w server
```

The setup script downloads the official Windows x64 release, verifies its published SHA-256 digest, and extracts only mailpit.exe using .NET. It does not change Windows execution policy, PATH or services. The binary lives in `.local-tools/`, and inbox storage in `.local-data/`; both are ignored by Git. The inbox retains up to 100 messages for up to one day. Recovery messages contain private links: keep this inbox local and keep its files out of shared backups/repositories.

The existing private `.env` received only missing local mail settings. Existing secrets were preserved. `.env.example` documents PUBLIC_APP_URL, MAIL_MODE, MAIL_FROM and SMTP settings with empty credential placeholders.

For real delivery, configure MAIL_MODE=smtp, an authenticated SMTP sender and a real MAIL_FROM address in private environment variables. Nonlocal SMTP requires TLS; certificate verification is not disabled. Production must use HTTPS recovery links and cannot use local mail mode. Sender/domain verification, real inbox delivery and provider configuration are deployment-phase work, not yet claimed complete.

References: [Mailpit installation](https://mailpit.axllent.org/docs/install/), [runtime options](https://mailpit.axllent.org/docs/configuration/runtime-options/), [SMTP transport options](https://nodemailer.com/smtp).

## Database and session security

Run the additive migration as the schema administrator:

```powershell
npm.cmd run db:recovery -w server
```

Enter the root password privately. Expect **Password recovery storage ready.** Existing users receive auth_version=0; existing sessions without a version remain usable for accounts whose credentials have not changed. No existing account, recipe or favorite is removed.

`password_resets` stores one current record per account: SHA-256 token hash, credential version, intended login area, expiry and creation time. The unique token hash is case-sensitive ASCII. The account foreign key cascades on deletion, and expiry has an index. Only the hash is stored in MySQL; the usable random token is carried in the email.

Each token uses 32 cryptographically random bytes and expires after 30 minutes. Resets validate the intended login area, current credential version, account state and expiry. The transaction locks the user first, checks and locks the token, updates the bcrypt hash and credential version, removes the token, and deletes every session for that user. Concurrent use of the same link permits one success. Reset completion schedules a password-change notification without including the password.

Session reads compare their credential version against the current user. Session writes use an INSERT/SELECT version check, preventing an old in-flight session from being saved again after a reset. Authentication middleware also checks the version. Bans increase it as well. The existing private terminal reset command now increments it and removes reset links too.

Recovery requests enqueue work without awaiting account lookup or SMTP. Eligible and ineligible email addresses receive the same 202 message, without account details or a token. IP limits allow five requests per 15 minutes; an email-hash limiter suppresses delivery beyond three requests per hour while returning the same generic success. There is also a 60-second issuance cooldown per account and a reset-attempt limit of ten per IP per 15 minutes. Existing global API limits apply.

The background queue is bounded to 100 pending jobs. It is process-local: an abrupt process stop can drop pending email work, and a lost email may require another request after the cooldown. Graceful shutdown drains it. A production deployment must evaluate durable email jobs/monitoring for its chosen host. Queue failures log a generic operator message without email addresses, tokens or credentials. SMTP failures invalidate only the failed token, not a newer one.

Reset URLs come exclusively from the configured PUBLIC_APP_URL origin; request Host and user-supplied redirects are not used. Usable tokens are URL fragments, not query parameters, so they are absent from HTTP request URLs and referrers. The reset page removes the fragment from the current history entry and keeps it in memory. Reloading clears that memory; reopen the complete email link to continue if it has not been used or expired.

The design follows the relevant [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

## API

All endpoints are public, use the existing allowed-origin check on POST, return no-store responses, and never automatically authenticate a reset user.

| Method | URL | Input | Success |
|---|---|---|---|
| POST | `/api/auth/forgot-password` | `{email}` | 202 generic message |
| POST | `/api/admin/forgot-password` | `{email}` | Same generic response; admin-eligible delivery only |
| POST | `/api/auth/reset-password` | `{token,password,confirmPassword}` | `{redirectTo:'/login'}` |
| POST | `/api/admin/reset-password` | Same input | `{redirectTo:'/admin/login'}` |

Invalid/expired/replayed links return a safe 400 message. Invalid fields return 400 with field paths. Abuse limits can return 429 with a retry interval. Passwords use the existing minimum 12 characters and maximum 72 UTF-8 bytes.

## Files

- `server/database/recovery.sql`, `schema.sql`, `scripts/check-db.js`
- `server/src/services/mail.js` and `password-recovery.js`
- `server/src/routes/mysql-api.js`, `app.js`, `index.js`
- `server/src/db/session-store.js`, `middleware/auth.js`, `data/moderation.js`
- `server/src/data/mysql-store.js`, `data/saved-collections.js`, `middleware/errors.js`: safe field-specific validation errors
- `server/scripts/reset-password.js`, `setup-mail.js`, `mail-dev.js`
- `server/.env.example`, private `server/.env`, `.gitignore`, both package manifests and root lockfile
- `client/src/pages/Recovery.jsx`, `App.jsx`, `Account.jsx`, `Admin.jsx`, `Editor.jsx`
- `client/src/components/ui.jsx`, `PhotoEditor.jsx`, `StepIngredientsEditor.jsx`, `RecipeReviews.jsx`, `ReportButton.jsx`, `ProfileEditor.jsx`, `SavedCollections.jsx`
- `client/src/styles.css`
- `server/test/recovery.test.js`, `saved-collections.test.js`, `client/e2e/recovery.spec.js`, `saved-collections.spec.js`, `playwright.config.js`

## Verification

The production build passed. All 19 API/unit/MySQL tests passed. The full browser run passed all 54 desktop/mobile executions, including actual local SMTP delivery and the existing member/admin workflows. After the final field-error refinements, another production build and all 19 API tests passed; four targeted browser executions passed for dynamic ingredient errors and duplicate-name field association. That covers 56 distinct desktop/mobile cases across the runs. The desktop admin and emulated-mobile member recovery screenshots were visually inspected.

The first API run exposed a changed status for an existing banned-account test. Session reads now retain the current-credential session long enough for the existing authentication middleware to issue its intended 403; credential-version mismatches still invalidate the session. The recovery fixture also explicitly advances its issuance timestamp before testing a second area's link, respecting the real cooldown. One test deliberately simulates SMTP failure and expects a generic operator warning; no real recipient delivery failure was observed in the local SMTP browser flows.

The API tests cover trusted origins, secure-mail configuration, identical known/unknown responses, token hashing, email cooldown, expiry, area binding, weak/mismatched/multibyte passwords, banned accounts, stale credential versions, replay, concurrent reset attempts, member/desk session revocation, rejected stale session writes, rate limits and simulated delivery failure. Test accounts are deleted afterwards.

The recovery browser tests use actual SMTP delivery into Mailpit for both member and administrator flows. They follow the received link, verify fragment removal, password confirmation errors and value preservation, complete the reset, reject the previous session, sign in with the new password and reject link reuse. Form tests cover native and server validation, focusable links, inline descriptions and password-manager autocomplete. A full browser regression run includes recipe/editor/media, reports/reviews/profiles, admin moderation, favorites/collections, cooking and shopping lists.

The Playwright server forces local SMTP configuration and its own trusted recovery origin; it never sends test mail through production SMTP. Its Mailpit process is started automatically when no local inbox is already running. Test emails remain in the ignored local inbox until retention removes them; their test accounts are deleted.

Physical-device, assistive-technology speech and full WCAG evaluation remain phase 11 tasks. Automated focus/ARIA/keyboard checks are not a complete accessibility conformance claim.

Repeat checks one command at a time:

```powershell
npm.cmd run build
npm.cmd run test:api -- --test-concurrency=1
npx.cmd playwright test --workers=1
```

## Try it

1. Stop an older development run with Ctrl+C, then run `npm.cmd run dev` from `C:\ulamify`. This now starts the inbox too.
2. Open `http://127.0.0.1:5173/login` and select Forgot password.
3. Enter the email for one of your registered accounts.
4. Open the local inbox at `http://127.0.0.1:8025` and open the reset email. It will not arrive in Gmail while MAIL_MODE=local.
5. Follow the link, choose and confirm a new password, then return to login.
6. Sign in with the new password. The old password, old sessions and the used link should fail.
7. Repeat through `/admin/login` for an administrator account to check its distinct recovery area.
8. Submit an incomplete registration form and follow a summary link to the field needing correction. Previously entered values should remain.

## Common errors

- Missing auth_version or password_resets: run db:recovery, inspect the final output and restart the server.
- No local email: check that the mail process is running and the inbox opens on 8025. Use the registered email. Wait at least a minute before another request; email/IP limits may suppress additional mail.
- Ports 1025/8025 occupied: stop your earlier local inbox/development run before starting another. Do not expose either port publicly.
- Missing portable binary after cloning: run mail:setup. The download is deliberately not committed to Git.
- Checksum/download error: do not bypass verification; check network access and the pinned official release.
- An incomplete link after refresh: reopen the original email link. An invalid/expired/used link needs a new request.
- Password rejected despite fitting 72 characters: bcrypt's limit is 72 UTF-8 bytes; characters such as emoji use multiple bytes.
- Local mail received but Gmail empty: local capture is the intended development behavior. Real delivery requires the authenticated SMTP setup described above.

## Security checkpoint and next phase

Recovery tokens are random, hashed, expiring, single-use and area-bound. Credentials remain server-only, sessions are versioned, SQL is parameterized, and public responses do not reveal account existence. HTTPS, a verified real sender and deployed delivery checks remain part of production launch.

Next: Upgrade phase 10, Filipino and English language support. Wait for “next” before starting it.
