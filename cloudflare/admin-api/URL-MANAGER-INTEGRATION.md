# URL Manager integration for the live toolz-admin-api Worker

The Admin Studio calls the live Worker at `toolz-admin-api.lakninduk.workers.dev`. Keep the existing `DB` binding for admins, sessions, tools and maintenance. Add a second D1 binding named exactly `LINK_DB` pointing to the same database used by `toolz-link-api`.

Do not replace the whole Admin Worker with the URL Shortener Worker. Add the two snippets below to the existing Admin Worker source, then deploy it.

## 1. Add the compatible link-password helper

Place this beside the existing password helper functions. The shortener stores PBKDF2 hashes in base64url format, so this helper must remain separate from the Admin account hash function.

```js
const LINK_PBKDF2_ITERATIONS = 100000;

function linkB64Url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\\+/g, "-")
    .replace(/\\//g, "_")
    .replace(/=+$/g, "");
}

async function linkPasswordHash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: enc.encode(salt),
    iterations: LINK_PBKDF2_ITERATIONS,
    hash: "SHA-256"
  }, key, 256);

  return linkB64Url(bits);
}
```

## 2. Add the URL Manager API routes

In `handle(request, env)`, find the authenticated-admin check:

```js
if (!admin) {
  return fail("Authentication required.", 401);
}
```

Immediately after that check, insert:

```js
// URL SHORTENER MANAGEMENT: ADMIN + OWNER
if (action === "links") {
  if (!["admin", "owner"].includes(admin.role)) {
    return fail("Administrator access required.", 403);
  }

  if (!env.LINK_DB) {
    return fail("URL database binding LINK_DB is missing.", 503);
  }

  if (method === "GET" && !parts[1]) {
    const search = (url.searchParams.get("search") || "").trim().slice(0, 200);
    const status = url.searchParams.get("status") || "all";
    const conditions = [];
    const values = [];

    if (status === "active") conditions.push("is_active=1");
    if (status === "revoked") conditions.push("is_active=0");

    if (search) {
      conditions.push("(slug LIKE ? OR destination_url LIKE ?)");
      values.push("%" + search + "%", "%" + search + "%");
    }

    const where = conditions.length ? " WHERE " + conditions.join(" AND ") : "";

    const rows = await env.LINK_DB.prepare(
      "SELECT slug,destination_url,created_at,click_count,is_active,expires_at," +
      "CASE WHEN password_hash IS NULL THEN 0 ELSE 1 END AS is_protected " +
      "FROM links" + where + " ORDER BY created_at DESC LIMIT 250"
    ).bind(...values).all();

    const stats = await env.LINK_DB.prepare(
      "SELECT COUNT(*) AS total," +
      "SUM(CASE WHEN is_active=1 THEN 1 ELSE 0 END) AS active," +
      "SUM(click_count) AS clicks " +
      "FROM links"
    ).first();

    return json({
      links: rows.results || [],
      stats: {
        total: Number(stats?.total || 0),
        active: Number(stats?.active || 0),
        clicks: Number(stats?.clicks || 0)
      }
    });
  }

  if (parts[1] && parts[2] === "status" && method === "POST") {
    let body;
    try {
      body = await readBody(request, 4000);
    } catch (e) {
      return fail(e.message);
    }

    if (typeof body?.active !== "boolean") {
      return fail("Choose whether this short link should be active.");
    }

    const result = await env.LINK_DB.prepare(
      "UPDATE links SET is_active=? WHERE slug=?"
    ).bind(body.active ? 1 : 0, parts[1]).run();

    if (!result.meta?.changes) return fail("Short link not found.", 404);
    return json({ ok: true, active: body.active });
  }

  if (parts[1] && parts[2] === "settings" && method === "PUT") {
    const slug = parts[1];
    let body;

    try {
      body = await readBody(request, 12000);
    } catch (e) {
      return fail(e.message);
    }

    const expiresAt = body?.expiresAt === null ? null : Number(body?.expiresAt);

    if (expiresAt !== null &&
        (!Number.isSafeInteger(expiresAt) || expiresAt <= now())) {
      return fail("Expiry must be a future date, or choose Lifetime.");
    }

    const passwordAction = body?.passwordAction || "keep";
    if (!["keep", "remove", "set"].includes(passwordAction)) {
      return fail("Invalid password setting.");
    }

    let salt = null;
    let passwordHashValue = null;

    if (passwordAction === "set") {
      if (typeof body.password !== "string" ||
          body.password.length < 8 ||
          body.password.length > 128) {
        return fail("Link password must be 8-128 characters.");
      }

      salt = linkB64Url(crypto.getRandomValues(new Uint8Array(16)));
      passwordHashValue = await linkPasswordHash(body.password, salt);
    }

    const exists = await env.LINK_DB.prepare(
      "SELECT slug FROM links WHERE slug=?"
    ).bind(slug).first();

    if (!exists) return fail("Short link not found.", 404);

    if (passwordAction === "keep") {
      await env.LINK_DB.prepare(
        "UPDATE links SET expires_at=? WHERE slug=?"
      ).bind(expiresAt, slug).run();
    } else if (passwordAction === "remove") {
      await env.LINK_DB.prepare(
        "UPDATE links SET expires_at=?,password_salt=NULL,password_hash=NULL WHERE slug=?"
      ).bind(expiresAt, slug).run();
    } else {
      await env.LINK_DB.prepare(
        "UPDATE links SET expires_at=?,password_salt=?,password_hash=? WHERE slug=?"
      ).bind(expiresAt, salt, passwordHashValue, slug).run();
    }

    return json({ ok: true, expiresAt });
  }

  if (parts[1] && method === "DELETE") {
    const result = await env.LINK_DB.prepare(
      "DELETE FROM links WHERE slug=?"
    ).bind(parts[1]).run();

    if (!result.meta?.changes) return fail("Short link not found.", 404);

    await env.LINK_DB.prepare(
      "DELETE FROM unlock_attempts WHERE slug=?"
    ).bind(parts[1]).run();

    return json({ ok: true });
  }
}
```

## 3. API routes used by Admin Studio

- `GET /api/admin/links?search=...&status=all|active|revoked`
- `POST /api/admin/links/:slug/status` with `{"active":true|false}`
- `PUT /api/admin/links/:slug/settings` with `{"expiresAt":<unix-seconds-or-null>,"passwordAction":"keep|remove|set","password":"..."}`
- `DELETE /api/admin/links/:slug`

Lifetime links are represented by `expires_at = NULL`. Regular link creation remains limited to 1–30 days by the public shortener Worker. Only authenticated Admin/Owner accounts can change expiry to lifetime.

## 4. Deploy and test

1. Add the `LINK_DB` D1 binding to the existing `toolz-admin-api` Worker. Do not change `DB`.
2. Add the helper and route block above to the live Worker source.
3. Deploy the Worker.
4. Open `https://toolz.run.place/admin/` and sign in as an Admin or Owner.
5. Open **URL Shortener**. Confirm the links list loads, then test Settings on a test link before changing important links.

The password hash helper is deliberately compatible with the current `toolz-link-api` Worker format. Never expose or return stored password salts or hashes in API responses.
