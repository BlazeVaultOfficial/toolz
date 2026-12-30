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

## 3A. Connect the URL Shortener database to Admin Studio

The URL Shortener uses its own D1 database. To let the owner manage links from Admin Studio:

1. Open the Cloudflare Pages project serving `toolz.run.place`.
2. Go to **Settings → Functions → D1 database bindings**.
3. Add a binding with variable name exactly `LINK_DB`.
4. Select the same D1 database used by the `toolz-link-api` Worker (the database containing the `links` table).
5. Add it to Production and redeploy the Pages project.

The repository's Pages Functions API now supports both Admin and Owner access to URL management, including search, click counts, password changes, expiry changes, lifetime links, revoke/restore and deletion. The currently configured Admin Studio frontend still calls the separate `toolz-admin-api` Worker, so those capabilities will become live only after the same API changes are deployed to that Worker. Keep the `LINK_DB` binding on whichever runtime serves `/api/admin/links`.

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
