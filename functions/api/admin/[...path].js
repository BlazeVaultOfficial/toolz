import {
  json, fail, validOrigin, readJson, sha256, randomToken, passwordHash, verifyPassword,
  getAdmin, sessionCookie, clearCookie, validUsername, validPassword, validSlug, slugify
} from "../../_lib/admin.js";

const now = () => Math.floor(Date.now() / 1000);
const LINK_PBKDF2_ITERATIONS = 100000;
function b64url(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""); }
async function linkPasswordHash(password,salt) {
  const material = await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:LINK_PBKDF2_ITERATIONS,hash:"SHA-256"},material,256);
  return b64url(bits);
}

const cleanAdmin = row => ({ id: row.id, username: row.username, role: row.role, created_at: row.created_at });

async function createAdmin(env, username, password, role, createdBy = null) {
  const salt = randomToken(16);
  const hash = await passwordHash(password, salt);
  return env.DB.prepare(
    "INSERT INTO admins (username,password_hash,password_salt,role,created_by,created_at) VALUES (?,?,?,?,?,?)"
  ).bind(username, hash, salt, role, createdBy, now()).run();
}

export async function onRequest({ request, env }) {
  if (!env.DB) return fail("Admin database is not configured. Add the D1 binding named DB.", 503);
  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/api\/admin\/?/, "").split("/").filter(Boolean);
  const action = parts[0] || "";
  const method = request.method.toUpperCase();

  if (method !== "GET" && !validOrigin(request)) return fail("Invalid request origin.", 403);

  if (action === "setup" && method === "POST") {
    const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM admins").first();
    if (Number(count?.total || 0) > 0) return fail("Initial setup has already been completed.", 409);
    if (!env.ADMIN_SETUP_KEY || env.ADMIN_SETUP_KEY.length < 32) return fail("Set a strong ADMIN_SETUP_KEY secret in Cloudflare Pages first.", 503);
    let body;
    try { body = await readJson(request, 12000); } catch (e) { return fail(e.message); }
    if (!body || typeof body.setupKey !== "string" || await sha256(body.setupKey) !== await sha256(env.ADMIN_SETUP_KEY)) return fail("Invalid setup key.", 403);
    if (!validUsername(body.username) || !validPassword(body.password)) return fail("Use a username of 3–32 characters and a password of at least 12 characters.");
    try {
      await createAdmin(env, body.username, body.password, "owner");
      return json({ ok: true, message: "Owner account created. Sign in now." }, 201);
    } catch (e) { return fail("Could not create the owner account. The username may already exist.", 409); }
  }

  if (action === "login" && method === "POST") {
    let body;
    try { body = await readJson(request, 12000); } catch (e) { return fail(e.message); }
    if (!body || typeof body.username !== "string" || typeof body.password !== "string") return fail("Enter your username and password.");
    const user = await env.DB.prepare("SELECT * FROM admins WHERE username=?").bind(body.username).first();
    if (!user || !(await verifyPassword(body.password, user.password_salt, user.password_hash))) return fail("Incorrect username or password.", 401);
    const token = randomToken(32);
    const expires = now() + 604800;
    await env.DB.prepare("INSERT INTO admin_sessions (token_hash,admin_id,expires_at,created_at) VALUES (?,?,?,?)")
      .bind(await sha256(token), user.id, expires, now()).run();
    return json({ ok: true, admin: cleanAdmin(user) }, 200, { "Set-Cookie": sessionCookie(token) });
  }

  if (action === "logout" && method === "POST") {
    const currentToken = request.headers.get("Cookie") || "";
    const match = currentToken.match(/(?:^|;\s*)tz_admin_session=([^;]+)/);
    if (match) {
      const token = decodeURIComponent(match[1]);
      await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash=?").bind(await sha256(token)).run();
    }
    return json({ ok: true }, 200, { "Set-Cookie": clearCookie });
  }

  const admin = await getAdmin(request, env);
  if (action === "me" && method === "GET") {
    if (!admin) return fail("Authentication required.", 401);
    const stats = await env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN published=1 THEN 1 ELSE 0 END) AS published FROM tools").first();
    const admins = admin.role === "owner" ? await env.DB.prepare("SELECT COUNT(*) AS total FROM admins").first() : null;
    return json({ admin, stats: { total: stats?.total || 0, published: stats?.published || 0, admins: admins?.total ?? null } });
  }

  if (!admin) return fail("Authentication required.", 401);

  if (action === "tools" && parts[1] && parts[2] === "source" && method === "GET") {
    const row = await env.DB.prepare("SELECT html FROM tools WHERE slug=?").bind(parts[1]).first();
    if (!row) return fail("Tool not found.", 404);
    return json({ html: row.html });
  }

  if (action === "tools" && method === "GET") {
    const rows = await env.DB.prepare("SELECT id,slug,name,description,category,icon,published,updated_at FROM tools ORDER BY updated_at DESC").all();
    return json({ tools: rows.results || [] });
  }

  if (action === "tools" && method === "POST") {
    let body;
    try { body = await readJson(request, 1200000); } catch (e) { return fail(e.message, 413); }
    const name = String(body?.name || "").trim().slice(0, 90);
    const description = String(body?.description || "").trim().slice(0, 240);
    const category = String(body?.category || "Utilities").trim().slice(0, 40);
    const icon = String(body?.icon || "🧰").trim().slice(0, 12);
    const slug = slugify(body?.slug || name);
    const html = body?.html;
    if (!name || !description || !validSlug(slug) || typeof html !== "string" || !html.trim()) return fail("Complete the name, description, URL slug and HTML code.");
    if (new TextEncoder().encode(html).length > 750000) return fail("HTML code must be smaller than 750 KB.", 413);
    try {
      await env.DB.prepare("INSERT INTO tools (slug,name,description,category,icon,html,published,created_by,updated_at,created_at) VALUES (?,?,?,?,?,?,1,?,?,?)")
        .bind(slug,name,description,category,icon,html,admin.id,now(),now()).run();
      return json({ ok: true, slug, url: "/tools/" + slug + "/" }, 201);
    } catch (e) { return fail("Could not publish. That URL slug may already be in use.", 409); }
  }

  if (action === "tools" && parts[1] && method === "PUT") {
    const slug = parts[1];
    if (!validSlug(slug)) return fail("Invalid tool URL.");
    let body;
    try { body = await readJson(request, 1200000); } catch (e) { return fail(e.message, 413); }
    const name = String(body?.name || "").trim().slice(0, 90);
    const description = String(body?.description || "").trim().slice(0, 240);
    const category = String(body?.category || "Utilities").trim().slice(0, 40);
    const icon = String(body?.icon || "🧰").trim().slice(0, 12);
    const html = body?.html;
    if (!name || !description || typeof html !== "string" || !html.trim()) return fail("Complete all required fields and HTML code.");
    if (new TextEncoder().encode(html).length > 750000) return fail("HTML code must be smaller than 750 KB.", 413);
    const result = await env.DB.prepare("UPDATE tools SET name=?,description=?,category=?,icon=?,html=?,updated_at=? WHERE slug=?")
      .bind(name,description,category,icon,html,now(),slug).run();
    if (!result.meta?.changes) return fail("Tool not found.", 404);
    return json({ ok: true, slug });
  }

  if (action === "tools" && parts[1] && parts[2] === "visibility" && method === "POST") {
    const slug = parts[1];
    let body;
    try { body = await readJson(request, 4000); } catch (e) { return fail(e.message); }
    const published = body?.published ? 1 : 0;
    const result = await env.DB.prepare("UPDATE tools SET published=?,updated_at=? WHERE slug=?").bind(published,now(),slug).run();
    if (!result.meta?.changes) return fail("Tool not found.", 404);
    return json({ ok: true, published: !!published });
  }

  if (action === "tools" && parts[1] && method === "DELETE") {
    const result = await env.DB.prepare("DELETE FROM tools WHERE slug=?").bind(parts[1]).run();
    if (!result.meta?.changes) return fail("Tool not found.", 404);
    return json({ ok: true });
  }

  if (action === "links") {
    if (!["owner", "admin"].includes(admin.role)) return fail("Administrator access required.", 403);
    if (!env.LINK_DB) return fail("URL Shortener database is not connected. Add the LINK_DB D1 binding to Cloudflare Pages.", 503);
    if (method === "GET") {
      const search = (url.searchParams.get("search") || "").trim().slice(0, 200);
      const status = url.searchParams.get("status") || "all";
      const conditions = []; const values = [];
      if (status === "active") conditions.push("is_active=1");
      else if (status === "revoked") conditions.push("is_active=0");
      if (search) { conditions.push("(slug LIKE ? OR destination_url LIKE ?)"); values.push("%"+search+"%", "%"+search+"%"); }
      const where = conditions.length ? " WHERE " + conditions.join(" AND ") : "";
      const rows = await env.LINK_DB.prepare("SELECT slug,destination_url,created_at,click_count,is_active,expires_at,CASE WHEN password_hash IS NULL THEN 0 ELSE 1 END AS is_protected FROM links"+where+" ORDER BY created_at DESC LIMIT 250").bind(...values).all();
      const stats = await env.LINK_DB.prepare("SELECT COUNT(*) AS total,SUM(CASE WHEN is_active=1 THEN 1 ELSE 0 END) AS active,SUM(click_count) AS clicks,SUM(CASE WHEN expires_at IS NULL THEN 1 ELSE 0 END) AS lifetime FROM links").first();
      return json({links:rows.results||[],stats:{total:stats?.total||0,active:stats?.active||0,clicks:stats?.clicks||0,lifetime:stats?.lifetime||0}});
    }
    if (parts[1] && parts[2] === "status" && method === "POST") {
      let body; try { body = await readJson(request,4000); } catch(e) { return fail(e.message); }
      if (typeof body?.active !== "boolean") return fail("Choose whether this short link should be active.");
      const result = await env.LINK_DB.prepare("UPDATE links SET is_active=? WHERE slug=?").bind(body.active?1:0,parts[1]).run();
      if (!result.meta?.changes) return fail("Short link not found.",404);
      return json({ok:true,active:body.active});
    }
    if (parts[1] && parts[2] === "settings" && method === "PUT") {
      const slug = parts[1]; let body;
      try { body = await readJson(request,12000); } catch(e) { return fail(e.message); }
      const expiresAt = body?.expiresAt === null ? null : Number(body?.expiresAt);
      if (expiresAt !== null && (!Number.isSafeInteger(expiresAt) || expiresAt <= now())) return fail("Expiry must be a future date, or choose Lifetime.");
      const passwordAction = body?.passwordAction || "keep";
      if (!["keep","remove","set"].includes(passwordAction)) return fail("Invalid password setting.");
      let salt = null, hash = null;
      if (passwordAction === "set") {
        if (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 128) return fail("Link password must be 8-128 characters.");
        salt = b64url(crypto.getRandomValues(new Uint8Array(16)));
        hash = await linkPasswordHash(body.password,salt);
      }
      const exists = await env.LINK_DB.prepare("SELECT slug FROM links WHERE slug=?").bind(slug).first();
      if (!exists) return fail("Short link not found.",404);
      if (passwordAction === "keep") await env.LINK_DB.prepare("UPDATE links SET expires_at=? WHERE slug=?").bind(expiresAt,slug).run();
      else if (passwordAction === "remove") await env.LINK_DB.prepare("UPDATE links SET expires_at=?,password_salt=NULL,password_hash=NULL WHERE slug=?").bind(expiresAt,slug).run();
      else await env.LINK_DB.prepare("UPDATE links SET expires_at=?,password_salt=?,password_hash=? WHERE slug=?").bind(expiresAt,salt,hash,slug).run();
      return json({ok:true,expiresAt});
    }
    if (parts[1] && method === "DELETE") {
      const result = await env.LINK_DB.prepare("DELETE FROM links WHERE slug=?").bind(parts[1]).run();
      if (!result.meta?.changes) return fail("Short link not found.",404);
      await env.LINK_DB.prepare("DELETE FROM unlock_attempts WHERE slug=?").bind(parts[1]).run();
      return json({ok:true});
    }
  }

  if (action === "admins") {
    if (admin.role !== "owner") return fail("Only the owner can manage admin accounts.", 403);
    if (method === "GET") {
      const rows = await env.DB.prepare("SELECT id,username,role,created_at FROM admins ORDER BY created_at ASC").all();
      return json({ admins: rows.results || [] });
    }
    if (method === "POST") {
      let body;
      try { body = await readJson(request, 12000); } catch (e) { return fail(e.message); }
      if (!validUsername(body?.username) || !validPassword(body?.password)) return fail("Use a username of 3–32 characters and a password of at least 12 characters.");
      const role = body.role === "owner" ? "owner" : "admin";
      try {
        await createAdmin(env, body.username, body.password, role, admin.id);
        return json({ ok: true }, 201);
      } catch (e) { return fail("Could not add admin. The username may already exist.", 409); }
    }
    if (method === "DELETE" && parts[1]) {
      const id = Number(parts[1]);
      if (!Number.isInteger(id) || id === admin.id) return fail("You cannot remove your own active account.");
      const target = await env.DB.prepare("SELECT id,role FROM admins WHERE id=?").bind(id).first();
      if (!target) return fail("Admin not found.", 404);
      const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM admins WHERE role='owner'").first();
      if (target.role === "owner" && Number(count.total) <= 1) return fail("At least one owner account must remain.", 409);
      await env.DB.prepare("DELETE FROM admins WHERE id=?").bind(id).run();
      await env.DB.prepare("DELETE FROM admin_sessions WHERE admin_id=?").bind(id).run();
      return json({ ok: true });
    }
  }

  return fail("Endpoint not found.", 404);
}
