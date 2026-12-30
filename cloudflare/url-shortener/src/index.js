const encoder = new TextEncoder();
const BASE = "https://toolz.run.place";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}
function html(body, status = 200) {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" } });
}
function b64(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
function randomCode(length = 7) { const chars = "23456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ"; const bytes = crypto.getRandomValues(new Uint8Array(length)); return [...bytes].map(x => chars[x % chars.length]).join(""); }
async function digest(value) { return b64(await crypto.subtle.digest("SHA-256", encoder.encode(value))); }
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: encoder.encode(salt), iterations: 310000, hash: "SHA-256" }, key, 256);
  return b64(bits);
}
function safeDestination(value) {
  try { const u = new URL(value); return ["http:", "https:"].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; }
}
function validSlug(s) { return typeof s === "string" && /^[A-Za-z0-9_-]{3,30}$/.test(s); }
function page(slug, message = "") {
  const escaped = String(message).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  return html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Protected link | Toolz</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08080d;color:#fff;font:15px system-ui;padding:20px}.card{width:min(100%,420px);padding:28px;background:#101017;border:1px solid #302838;border-radius:18px}h1{font-size:23px;margin:0 0 8px}.muted{color:#938a9b;font-size:13px;line-height:1.6}label{display:block;margin:22px 0 8px;font-size:12px;font-weight:800}input{width:100%;padding:14px;background:#08080d;color:#fff;border:1px solid #403348;border-radius:9px;font:inherit}button{width:100%;margin-top:13px;padding:14px;border:0;border-radius:9px;background:#f59e0b;color:#17120a;font-weight:900;font-size:14px}.error{color:#fca5a5;margin-top:12px;font-size:12px}.brand{margin-top:20px;color:#938a9b;font-size:11px}</style><main class="card"><h1>🔒 Password protected</h1><p class="muted">This short link is protected. Enter the password shared by the link creator to continue.</p><form method="post" action="/s/${encodeURIComponent(slug)}"><label for="password">PASSWORD</label><input id="password" name="password" type="password" required minlength="1" maxlength="128" autocomplete="current-password" autofocus><button type="submit">Unlock link</button>${escaped ? `<p class="error">${escaped}</p>` : ""}</form><div class="brand">Secured by Toolz Link</div></main></html>`);
}
async function handleCreate(request, env) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== BASE) return json({ error: "Origin not allowed." }, 403);
  let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON." }, 400); }
  const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
  const normalizedUrl = rawUrl && /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(rawUrl) ? rawUrl : (rawUrl ? "https://" + rawUrl : "");
  const destination = safeDestination(normalizedUrl);
  if (!destination || destination.length > 8192) return json({ error: "Enter a valid HTTP or HTTPS URL (maximum 8192 characters)." }, 400);
  const alias = body.alias == null || body.alias === "" ? null : body.alias;
  if (alias && !validSlug(alias)) return json({ error: "Custom code must be 3-30 characters using letters, numbers, hyphens or underscores." }, 400);
  const password = body.password;
  if (password != null && (typeof password !== "string" || password.length < 8 || password.length > 128)) return json({ error: "Password must be 8-128 characters." }, 400);
  let slug = alias || randomCode();
  const salt = password ? b64(crypto.getRandomValues(new Uint8Array(16))) : null;
  const hash = password ? await hashPassword(password, salt) : null;
  const now = Math.floor(Date.now()/1000);
  const days = body.expiresInDays == null ? 30 : Number(body.expiresInDays);
  if (!Number.isInteger(days) || days < 1 || days > 30) return json({ error: "Regular links can expire from 1 to 30 days. Lifetime links are admin-only." }, 400);
  const expiresAt = now + days * 86400;
  const id = b64(crypto.getRandomValues(new Uint8Array(16)));
  try {
    await env.DB.prepare("INSERT INTO links (id, slug, destination_url, password_salt, password_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, slug, destination, salt, hash, now, expiresAt).run();
  } catch (e) {
    if (String(e).includes("UNIQUE")) return json({ error: alias ? "That custom code is already taken." : "Please retry creating your link." }, 409);
    return json({ error: "Database error. Please try again later." }, 500);
  }
  return json({ shortUrl: BASE + "/s/" + encodeURIComponent(slug), protected: !!password, expiresAt });
}
async function handleRedirect(request, env, slug) {
  const row = await env.DB.prepare("SELECT slug, destination_url, password_salt, password_hash, is_active, expires_at FROM links WHERE slug = ? LIMIT 1").bind(slug).first();
  if (!row || !row.is_active) return html("<!doctype html><title>Link unavailable</title><h2>This short link is unavailable.</h2>", 404);
  if (row.expires_at != null && Number(row.expires_at) <= Math.floor(Date.now()/1000)) return html("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Link expired | Toolz</title><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#08080d;color:#fff;font:16px system-ui\"><main style=\"padding:28px;background:#101017;border:1px solid #302838;border-radius:16px\"><h2>This short link has expired.</h2><p style=\"color:#938a9b\">Ask the link creator for a new link.</p></main></body></html>", 410);
  if (!row.password_hash) {
    await env.DB.prepare("UPDATE links SET click_count = click_count + 1 WHERE slug = ?").bind(slug).run();
    return Response.redirect(row.destination_url, 302);
  }
  if (request.method === "GET") return page(slug);
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, POST" } });
  const form = await request.formData();
  const password = form.get("password");
  if (typeof password !== "string" || password.length > 128) return page(slug, "Incorrect password. Please try again.");
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const visitorHash = await digest(ip + ":" + (env.RATE_LIMIT_SALT || "toolz-link"));
  const since = Math.floor(Date.now()/1000) - 900;
  const attempts = await env.DB.prepare("SELECT COUNT(*) AS total FROM unlock_attempts WHERE slug = ? AND visitor_hash = ? AND attempted_at > ?").bind(slug, visitorHash, since).first();
  if ((attempts?.total || 0) >= 10) return html("<!doctype html><title>Try later</title><h2>Too many attempts. Please try again in 15 minutes.</h2>", 429);
  await env.DB.prepare("INSERT INTO unlock_attempts (slug, visitor_hash, attempted_at) VALUES (?, ?, ?)").bind(slug, visitorHash, Math.floor(Date.now()/1000)).run();
  const candidate = await hashPassword(password, row.password_salt);
  const a = encoder.encode(candidate), b = encoder.encode(row.password_hash);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] || 0) ^ (b[i] || 0);
  const valid = diff === 0;
  if (!valid) return page(slug, "Incorrect password. Please try again.");
  await env.DB.prepare("UPDATE links SET click_count = click_count + 1 WHERE slug = ?").bind(slug).run();
  return Response.redirect(row.destination_url, 303);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": BASE, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
    if (url.pathname === "/api/links" && request.method === "POST") {
      const result = await handleCreate(request, env);
      const headers = new Headers(result.headers); headers.set("Access-Control-Allow-Origin", BASE); headers.set("Vary", "Origin");
      return new Response(result.body, { status: result.status, headers });
    }
    const match = url.pathname.match(/^\/s\/([A-Za-z0-9_-]{3,30})$/);
    if (match) return handleRedirect(request, env, match[1]);
    return json({ error: "Not found." }, 404);
  }
};