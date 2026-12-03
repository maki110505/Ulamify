# Public deployment: Render + TiDB + Brevo

## Current status

Prepared and locally verified; a public Render service has not been created or verified yet. The owner signs in, pushes source to GitHub and imports secrets privately. This guide does not claim a live URL.

One free Render Node web service serves `client/dist` and `/api` through Express. TiDB stores accounts, recipes, uploaded photo variants, sessions and preferences. Brevo sends mail over HTTPS. Keeping browser requests on one origin lets Secure, HttpOnly, SameSite=Lax member/admin cookies work on desktop and mobile without third-party cookies or cross-site CORS.

## 1. Publish the prepared source yourself

From PowerShell in `C:\ulamify`:

```powershell
git branch --show-current
git add .gitignore README.md read.md client server testing render.yaml
git diff --cached --stat
git commit -m "Prepare public deployment and email confirmation"
git push -u origin HEAD
```

The branch at preparation was `feature/signup-onboarding`. Choose the branch printed on your own terminal in Render; a merge is not required to deploy that branch. These add paths intentionally leave the unrelated stray root file alone. Private `.env*`, `.local-data/` and exports remain ignored. Do not force-add them. Before committing, use `git diff --cached --name-only` if you want to review the names.

## 2. Create one Free web service

1. Sign in at https://dashboard.render.com with GitHub.
2. Choose **New → Web Service → Git Provider** and connect the Ulamify repository. A private repository can remain private.
3. Select the pushed branch containing these changes.
4. Use these settings:

| Setting | Value |
|---|---|
| Name | An available Ulamify name; Render assigns the final URL |
| Region | Singapore |
| Language/runtime | Node |
| Root directory | Leave blank: this is an npm-workspaces repository |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Instance type | **Free** |
| Health check path, under Advanced | `/api/health` |
| Auto deploy, under Advanced | Off initially; use manual deploys while learning |

`render.yaml` records equivalent settings for an optional Blueprint deployment. Use either the Web Service form or a Blueprint, not both; this project needs only one service. Do not add a Render database: TiDB is already configured.

## 3. Add private environment variables

Preparation already created ignored `C:\ulamify\.local-data\deployment\render.env`. Open it through VS Code's **Ctrl+P** by entering `.local-data/deployment/render.env`. Copy its contents into Render's **Environment Variables → Add from .env** form. Do not paste the file in chat, screenshots, GitHub or build commands.

If it needs regeneration after changing the local runtime database/email configuration:

```powershell
npm.cmd run deploy:prepare -w server
```

The exporter selects only the existing runtime TiDB account and Brevo configuration. It creates a separate production session secret and preserves that secret on repeat runs. It leaves `server/.env` unchanged. The export excludes local ports, localhost URLs, SMTP/Mailpit settings, CA paths and migration credentials. Render's own `PORT` is used automatically; do not copy local `PORT=5000` or set `VITE_API_URL`.

Leave `PUBLIC_APP_URL` and `CLIENT_ORIGIN` absent for the initial Render deployment. In production, trusted links and permitted mutation origins use Render's injected `RENDER_EXTERNAL_URL`. If using a custom domain later, set `PUBLIC_APP_URL` to its exact HTTPS origin and redeploy. The code never trusts an incoming Host header to construct confirmation links.

Choose **Deploy Web Service** after the settings and private environment variables are entered. Wait for the service to show **Live**. Keep the assigned `https://...onrender.com` URL.

## 4. Verify the public website

1. Open `<public-url>/api/health`. Expect `success: true`, `database: "connected"`, `provider: "tidb"`.
2. Open the homepage and Browse. Check recipe pictures, ingredient search and direct refresh of a recipe URL.
3. Use a new email you control to register. Open the latest confirmation email on a phone or computer, press Confirm, and complete/skip setup. The link should contain the actual public URL.
4. Log out and log back in; refresh the page and verify the account stays signed in. Check favorites and the meal calendar.
5. Use a separate browser profile or private window to test another member account simultaneously. Two ordinary tabs share the same member cookie. The admin desk has a separate cookie, but two member identities need separate browser contexts.
6. Open `/admin/login` using an existing admin account; confirm the admin desk and member login remain independent.
7. Request Forgot password on the public website. Receive the six-digit code, change the password and verify old sessions stop working. Request fresh confirmation/reset mail on the public site; messages issued locally before deployment use a different secret/origin.
8. Upload a small test recipe photo, then manually redeploy the same source and confirm the photo and saved content persist in TiDB. Remove only your own test content afterward.

Do not reimport or seed TiDB: its data and the email-auth migration are already present. Do not run fixture tests against real user accounts.

## Troubleshooting and limits

- **Build cannot find package.json / workspace:** root directory must be blank, with the root `package-lock.json` committed.
- **No open port:** keep `HOST=0.0.0.0`; the app uses Render's assigned `PORT`.
- **Localhost or HTTPS configuration error:** remove imported local `PUBLIC_APP_URL`/`CLIENT_ORIGIN`; keep `NODE_ENV=production` and `TRUST_PROXY=1` behind Render's proxy.
- **503 health check:** inspect private DB host/user/password/TLS settings. If TiDB has IP restrictions, allow Render's documented outbound ranges for the chosen service. Keep certificate verification enabled and use the restricted runtime account.
- **Login does not persist:** verify HTTPS, `TRUST_PROXY=1`, a stable `SESSION_SECRET`, and same-origin `/api` requests. Never solve this by disabling Secure cookies.
- **Missing email:** check Spam and Brevo transactional logs privately. Confirm `MAIL_MODE=brevo`, the verified `MAIL_FROM`, API key permissions and remaining delivery allowance. A Gmail sender is currently verified; authenticating an owned sender domain remains an inbox-delivery improvement.
- **First visit is slow:** Free services spin down after 15 idle minutes; startup can take about a minute. Free hosting has usage limits and is suitable for this student demo, not an uptime guarantee. The in-process email queue is not a durable outbox; after a terminated send, users can request another email after the cooldown.
- **GitHub push does not update the website:** auto deploy is deliberately off. Use **Manual Deploy → Deploy latest commit** on the configured branch.
- **Not immediately in Google:** public access through the URL and search-engine indexing are separate. Search Console, sitemap and launch metadata are later work; indexing/ranking are not guaranteed.

## Verification recorded before publishing

- Client production build passed.
- All 21 unit tests passed; database cases were excluded from that unit-only run and the deployment integration was then run separately.
- Targeted deployment checks: 4 passed, including real TiDB sessions, production Secure cookies, member/admin separation, trusted origins, deep React links, static serving and secret-path protection. Fixture account cleanup completed.
- `npm audit --omit=dev` reported zero known vulnerabilities in the installed production dependency lockfile at preparation time.
- Private deployment export is ignored by Git. Whitespace checks passed.
- Public-host checks above remain pending until Render is created.

Sources: [Render Express deployment](https://render.com/docs/deploy-node-express-app), [web services and port binding](https://render.com/docs/web-services), [Render environment variables](https://render.com/docs/environment-variables), [Free service limits](https://render.com/docs/free), [Node versions](https://render.com/docs/node-version), [Express behind proxies](https://expressjs.com/en/guide/behind-proxies/).
