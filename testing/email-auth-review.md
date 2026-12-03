# Signup confirmation links and password-reset codes

## Behavior

- New registrations create a pending account and send **Confirm email**, not a numeric signup code. Pending accounts receive no authenticated session and cannot use protected member/admin APIs. Login with the correct password can request another confirmation email.
- The email button opens `/confirm-email#id=...&token=...`. The page removes the fragment from the address bar and keeps the credential only in memory. Opening the page does not mutate the account; the user presses its clear Confirm email button. This avoids ordinary email-link scanners confirming an account just by fetching its URL. Confirmation starts a normal session and opens the existing five-step setup.
- Confirmation links use 32 random bytes, last 30 minutes and work once. Resending replaces the previous link. Reloading the confirmation page clears its in-memory credential; reopen the email link when necessary.
- Member and administrator Forgot password pages request a **six-digit reset code**, then accept that code plus a new password entered twice. Codes expire after 10 minutes. They are bound to the user, purpose, destination and credential version; member/admin flows cannot consume each other's codes.
- Successful reset consumes outstanding email challenges and old reset links, changes the bcrypt password hash, increments `auth_version`, removes both types of sessions, and sends a change notification. It does not automatically sign in the account.
- Existing accounts are grandfathered through `email_verification_required=FALSE`; they retain access. They were not falsely marked as newly email-verified. New API registrations always set the flag TRUE and require confirmation. SQL fixture/seed creation is trusted setup, not a public verification bypass.

## Storage and delivery

`server/database/email-auth.sql` adds two user fields plus `email_challenges` and `email_delivery_budget`. It was applied additively to TiDB using the separate migration administrator. Existing accounts and content were preserved. Fresh installations include these definitions in `schema.sql`. The normal runtime account still has only SELECT/INSERT/UPDATE/DELETE.

`server/src/services/email-auth.js` replaces the previous reset-link service. Long confirmation tokens and short reset codes are stored only as HMAC-SHA256 digests using the persistent session secret with purpose/destination separation. No plaintext code, token or password is stored in an email-challenge row. Wrong-code attempt increments commit even when verification fails. Challenges become unusable after five wrong attempts; resends have a 60-second cooldown and a persisted maximum of five sends per account/purpose/destination per hour. Public HTTP limits apply as well.

The application reserves at most 250 authentication-email attempts per UTC day, including change notices, to leave room below Brevo's current 300/day free allowance. Failed provider attempts still consume the conservative application budget. This does not control other campaigns/messages sent directly from the Brevo account.

Brevo delivery uses the fixed HTTPS API endpoint with a timeout, redirects rejected and provider-body logging suppressed. It works without outbound SMTP ports. The verified sender and API key live in ignored `server/.env.email`; activation copies only three mail settings into ignored `server/.env` and makes a private settings backup. Keys never enter React code or browser-visible responses. API keys remain restricted to transactional email permissions.

The provider accepted one real delivery-test email, and the owner confirmed receipt in Inbox. Automated account tests use captured mail or local Mailpit; they do not send fake accounts to Brevo. Gmail free-address sender warnings remain relevant: inbox placement is not guaranteed, and an authenticated domain is a deployment follow-up.

## Endpoints

All paths are under `/api`; browser mutations require the trusted Origin.

| Method | Endpoint | Behavior |
|---|---|---|
| POST | `/auth/register` | Pending signup; 201 with `verificationRequired`; no login cookie |
| POST | `/auth/login` | Existing/confirmed login; pending accounts return 202 with confirmation required |
| POST | `/auth/resend-confirmation` | Generic 202; database cooldown/send limits control delivery |
| POST | `/auth/confirm-email` | Single-use confirmation with `{id, token}`; starts member session |
| POST | `/auth/forgot-password`, `/admin/forgot-password` | Same generic 202 for known/unknown addresses; asynchronous code request |
| POST | `/auth/reset-password`, `/admin/reset-password` | `{email, code, password, confirmPassword}`; consumes code and revokes sessions |

Old password-reset-link payloads are no longer accepted by the public reset routes. The old `password_resets` table remains for compatibility and invalidation; no destructive table migration was performed.

## Running and testing

From `C:\ulamify`:

```powershell
npm.cmd run db:email-auth -w server
npm.cmd run mail:check -w server
npm.cmd run mail:use -w server
npm.cmd run dev
```

The database command is idempotent and uses private administrator configuration. `mail:check` sends one real test to the configured sender, so don't repeat it unnecessarily. `mail:use` preserves database and session-secret settings, backs up the previous configuration under `.local-data/email-config/`, and activates HTTPS delivery. Restart development after activation. `PUBLIC_APP_URL` must match the website users actually open; on localhost, a confirmation link works on that computer. Set the real HTTPS public origin at deployment.

For isolated testing, use `MAIL_MODE=local` and Mailpit. Playwright explicitly overrides mail settings to local mode, even when the normal app uses Brevo. The updated API fixture helper captures mail and confirms signup through the real endpoint before other feature tests proceed. There is no production debug endpoint that reveals codes or confirmation tokens.

```powershell
npm.cmd test -w server -- --test-concurrency=1
npm.cmd run test:mysql -w server -- --test-concurrency=1
npm.cmd run build -w client
$env:E2E_BROWSER='chrome'
npx.cmd playwright test client/e2e/email-confirmation.spec.js client/e2e/recovery.spec.js --workers=1
```

The test runner lists actual `.test.js` files explicitly, avoiding operational `test-*.js` script discovery. Config/delivery unit tests, TiDB security tests and browser fixtures cover pending access, confirmation/replay/expiry, generic recovery responses, wrong-code persistence, concurrent consumption, failed delivery, old-session revocation, password-manager attributes, and English/Filipino errors. Automated accessibility and viewport checks supplement visual inspection; they do not establish full WCAG conformance.

## Verification completed

- All 18 unit checks passed. All 13 TiDB integration cases passed in the regression run; an unrelated missing Filipino error translation found in that run was fixed and verified by the subsequent complete unit run.
- All 10 desktop/mobile confirmation and recovery browser checks passed across the initial run and targeted retries. Two initial desktop failures under Windows resource pressure passed when rerun after database tests finished.
- The desktop and mobile signup/onboarding journeys both passed. The draft-save assertion now waits for completed navigation before reading saved preferences, avoiding a race between the test's GET and the app's awaited PUT.
- The final client production build, JavaScript syntax checks and whitespace checks passed. Mobile confirmation and recovery screenshots were visually inspected, with automated viewport and accessibility checks covering the tested confirmation screen.
- The active app initialized with Brevo HTTPS delivery and connected TiDB storage. A real delivery-test email reached the owner's Inbox; automated credential flows used captured mail or Mailpit. The configured Brevo secret was absent from the client build.

## Limits and follow-up

- Issuing uses the existing bounded in-process mail queue. Challenges/rate counters persist in TiDB, but unsent delivery jobs do not survive a forced process termination. Users can request a new email after the cooldown. Graceful shutdown drains the queue. A durable encrypted outbox is a future resilience improvement.
- Pending signup records reserve their usernames; automatic cleanup or a secure pending-account email-correction flow is future work.
- Deployment still needs production HTTPS/proxy/origin settings, the final public app URL, hosted mail secrets, and manual inbox tests from the public URL. Search-engine setup follows deployment.
- Never commit environment files, real exports, Mailpit data or private settings backups. Schema/migration SQL and fictional seeds remain shareable.

Sources: [Brevo transactional API](https://developers.brevo.com/docs/send-a-transactional-email), [Brevo free limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan), [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
