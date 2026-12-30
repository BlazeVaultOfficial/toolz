# Toolz Admin Studio setup

The Admin Studio is deployed with the Toolz Cloudflare Pages Functions. It uses Cloudflare D1 for administrator accounts, sessions and published tool HTML.

## 1. Create the D1 database

1. Open the Cloudflare dashboard and select the account hosting the Toolz Pages project.
2. Open **Workers & Pages → D1 SQL Database** and create a database named `toolz-admin`.
3. Open the new database's SQL console.
4. Copy and run the complete SQL from `admin/schema.sql`.

## 2. Bind D1 to the Pages project

1. Open **Workers & Pages → Pages → toolz-235** (or the Pages project currently serving `toolz.run.place`).
2. Open **Settings → Functions → D1 database bindings**.
3. Add a binding with variable name exactly `DB` and select the `toolz-admin` database.
4. Add it to the **Production** environment. Add the same binding to Preview only if you intend to test admin features on preview deployments.
5. Save and redeploy the latest deployment so the Functions runtime receives the binding.

## 3. Add the one-time owner setup secret

1. In the same Pages project, open **Settings → Environment variables**.
2. Add a secret named exactly `ADMIN_SETUP_KEY`.
3. Use a unique random secret of at least 32 characters. Do not use your admin password.
4. Add it to Production. Save and redeploy.

Keep this setup key private. It is only used while the database has zero admin accounts. Once the first owner is created, the setup endpoint permanently refuses another initial setup.

## 3A. Connect the URL Shortener database to the live Admin Worker

The Admin Studio frontend calls `https://toolz-admin-api.lakninduk.workers.dev`. The live Worker must therefore have its own D1 binding:

1. Open **Workers & Pages → Workers → toolz-admin-api**.
2. Open **Settings → Bindings → D1 database bindings**.
3. Add a binding with variable name exactly `LINK_DB`.
4. Select the same D1 database used by the `toolz-link-api` Worker, which contains the `links` and `unlock_attempts` tables.
5. Save and redeploy the Worker.

Keep the existing `DB` binding unchanged. It contains Admin accounts, sessions, tools and maintenance rules. Do not point `DB` at the shortener database. The URL manager must use `env.LINK_DB` for all short-link queries.

The integration snippets and exact insertion point are documented in `cloudflare/admin-api/URL-MANAGER-INTEGRATION.md`. The Admin Studio UI now exposes URL management to both Admin and Owner accounts. The API must also be updated on the live `toolz-admin-api` Worker before the new controls will work.

If you separately use the Cloudflare Pages Functions API, it has its own `LINK_DB` binding requirement under the Pages project's **Settings → Functions → D1 database bindings**.

4. Create the owner account

1. Open `https://toolz.run.place/admin/`.
2. Enter the setup key, choose a username (3–32 letters, numbers, dots, underscores or hyphens), and choose a password of at least 12 characters.
3. Create the owner account, then sign in with those credentials.

The setup key is not your login password. Do not share it with other administrators.

## 5. Add more administrators

From **Admin accounts**, the owner can create additional Admin or Owner accounts. Give each person their own username and temporary password through a private channel. Ask them to change/use a unique password; password changes are not currently exposed in the dashboard, so if a password needs rotation, remove that account and create it again with a new password.

- **Admin**: create, edit, publish, unpublish and delete tools.
- **Owner**: all tool permissions plus administrator account management.

Removing an account also revokes its active sessions. At least one Owner account must remain.

## 6. Publish a tool

1. Open **Tools manager → New tool**.
2. Enter the name, URL slug, short description, category and icon.
3. Paste a complete HTML document (up to 750 KB).
4. Select **Publish tool now**.

The tool is saved in D1 and published immediately at `https://toolz.run.place/tools/<slug>/`. The homepage directory reads published tool metadata from `/api/tools`, so new tools appear without manually editing `index.html`.

## Security notes

- Passwords are salted and hashed with PBKDF2-SHA-256. Passwords are never stored as plain text.
- Admin sessions use random opaque tokens stored as SHA-256 hashes in D1. The browser cookie is HttpOnly, Secure and SameSite=Strict, with a seven-day expiry.
- Admin API writes check the request origin. There is no public admin registration endpoint.
- User-supplied tool HTML is rendered in a sandboxed iframe without `allow-same-origin`, reducing access to the main Toolz origin and its admin session.
- Only publish HTML you trust and have permission to use. Sandboxing is an isolation layer, not a guarantee that arbitrary code is harmless.
- The Admin Studio requires the Cloudflare D1 binding and `ADMIN_SETUP_KEY` secret. Until both are configured and the SQL is applied, the dashboard will report that its database is unavailable.
