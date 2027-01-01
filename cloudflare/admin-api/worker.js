
const ORIGIN = "https://toolz.run.place";
const SITE_ORIGIN = "https://toolz.run.place";
const WORKER_ORIGIN = "https://toolz-admin-api.lakninduk.workers.dev";
const GITHUB_OWNER = "BlazeVaultOfficial";
const GITHUB_REPO = "toolz";
const GITHUB_BRANCH = "main";

const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Credentials": "true",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Vary": "Origin"
};

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...cors,
      ...headers
    }
  });
}

function fail(message, status = 400) {
  return json({ error: message }, status);
}

const now = () => Math.floor(Date.now() / 1000);
const enc = new TextEncoder();

function token(bytes = 32) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))]
    .map(x => x.toString(16).padStart(2, "0")).join("");
}

async function hash(value) {
  const data = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return [...new Uint8Array(data)]
    .map(x => x.toString(16).padStart(2, "0")).join("");
}

const PBKDF2_ITERATIONS = 100000;

async function passwordHash(password, salt) {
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
    iterations: PBKDF2_ITERATIONS,
    hash: "SHA-256"
  }, key, 256);

  return [...new Uint8Array(bits)]
    .map(x => x.toString(16).padStart(2, "0")).join("");
}

const LINK_PBKDF2_ITERATIONS=100000;
function linkB64Url(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
async function linkPasswordHash(password,salt){const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:LINK_PBKDF2_ITERATIONS,hash:"SHA-256"},key,256);return linkB64Url(bits);}
function randomLinkCode(length=7){const chars="23456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";const bytes=crypto.getRandomValues(new Uint8Array(length));return [...bytes].map(x=>chars[x%chars.length]).join("");}
function safeLinkDestination(value){try{const u=new URL(value);if(!["http:","https:"].includes(u.protocol)||u.username||u.password)return null;return u.href;}catch{return null;}}

async function readBody(request, max = 900000) {
  const text = await request.text();

  if (enc.encode(text).length > max) {
    throw new Error("Request too large.");
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON.");
  }
}

function cookie(request) {
  const match = (request.headers.get("Cookie") || "")
    .match(/(?:^|;\s*)tz_admin_session=([^;]+)/);

  try {
    return match ? decodeURIComponent(match[1]) : "";
  } catch {
    return "";
  }
}

function bearerToken(request) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function getSessionToken(request) {
  return bearerToken(request) || cookie(request);
}

function setCookie(value, age = 604800) {
  return "tz_admin_session=" + encodeURIComponent(value) +
    "; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=" + age;
}

const clearCookie =
  "tz_admin_session=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0";

async function getAdmin(request, env) {
  const value = getSessionToken(request);

  if (!value) return null;

  return await env.DB.prepare(
    "SELECT a.id,a.username,a.role FROM admin_sessions s JOIN admins a ON a.id=s.admin_id WHERE s.token_hash=? AND s.expires_at>?"
  ).bind(await hash(value), now()).first();
}

function slugify(value) {
  return String(value || "").toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}

function validSlug(value) {
  return typeof value === "string" &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
    value.length <= 70;
}

function validUsername(value) {
  return typeof value === "string" &&
    /^[a-zA-Z0-9_.-]{3,32}$/.test(value);
}

function validPassword(value) {
  return typeof value === "string" &&
    value.length >= 12 &&
    value.length <= 128;
}

async function createAdmin(env, username, password, role, createdBy = null) {
  const salt = token(16);
  const password_hash = await passwordHash(password, salt);

  return env.DB.prepare(
    "INSERT INTO admins (username,password_hash,password_salt,role,created_by,created_at) VALUES (?,?,?,?,?,?)"
  ).bind(username, password_hash, salt, role, createdBy, now()).run();
}

function htmlEscape(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function xmlEscape(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&apos;"
  })[c]);
}

// ============================================================
// GITHUB API HELPERS
// ============================================================

function githubHeaders(env) {
  if (!env.GITHUB_TOKEN) {
    throw new Error("GitHub publishing is not configured. Add the GITHUB_TOKEN Worker secret.");
  }

  return {
    "Authorization": "Bearer " + env.GITHUB_TOKEN,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
    "User-Agent": "Toolz-Auto-Publisher"
  };
}

function githubContentsUrl(path) {
  const safePath = path.split("/").map(encodeURIComponent).join("/");
  return "https://api.github.com/repos/" + GITHUB_OWNER + "/" +
    GITHUB_REPO + "/contents/" + safePath;
}

function base64EncodeUtf8(value) {
  const bytes = enc.encode(value);
  let binary = "";

  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }

  return btoa(binary);
}

function base64DecodeUtf8(value) {
  const binary = atob(String(value || "").replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new TextDecoder().decode(bytes);
}

async function githubGetFile(env, path) {
  const response = await fetch(
    githubContentsUrl(path) + "?ref=" + encodeURIComponent(GITHUB_BRANCH),
    { headers: githubHeaders(env) }
  );

  if (response.status === 404) return null;

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error("GitHub read failed (" + response.status + "): " +
      (data.message || "Unknown GitHub API error."));
  }

  if (!data.content || !data.sha) {
    throw new Error("GitHub returned an unexpected file response for " + path + ".");
  }

  return {
    sha: data.sha,
    content: base64DecodeUtf8(data.content)
  };
}

async function githubPutFile(env, path, content, message) {
  const existing = await githubGetFile(env, path);

  const payload = {
    message,
    content: base64EncodeUtf8(content),
    branch: GITHUB_BRANCH
  };

  if (existing) payload.sha = existing.sha;

  const response = await fetch(githubContentsUrl(path), {
    method: "PUT",
    headers: githubHeaders(env),
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error("GitHub write failed (" + response.status + "): " +
      (data.message || "Unknown GitHub API error."));
  }

  return data;
}

async function githubDeleteFile(env, path, message) {
  const existing = await githubGetFile(env, path);
  if (!existing) return false;

  const response = await fetch(githubContentsUrl(path), {
    method: "DELETE",
    headers: githubHeaders(env),
    body: JSON.stringify({
      message,
      sha: existing.sha,
      branch: GITHUB_BRANCH
    })
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error("GitHub delete failed (" + response.status + "): " +
      (data.message || "Unknown GitHub API error."));
  }

  return true;
}

// ============================================================
// TOOL WRAPPER
// Maintenance controller is automatically included here.
// Original tool HTML stays unchanged.
// ============================================================

function makeToolWrapper(slug, name, description) {
  const pageUrl = SITE_ORIGIN + "/tools/" + slug + "/";
  const workerUrl = WORKER_ORIGIN + "/tools/" + slug + "/";
  const title = htmlEscape(name + " | Toolz");
  const desc = htmlEscape(description);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${pageUrl}">
<meta name="robots" content="index,follow">
<meta name="theme-color" content="#08080d">

<script src="${SITE_ORIGIN}/feedback.js" defer></script>
<script src="${SITE_ORIGIN}/maintenance-client.js" defer></script>

<style>
*{box-sizing:border-box}
html,body{
  margin:0;
  width:100%;
  height:100%;
  background:#08080d;
  color:#fff;
  font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif
}
body{overflow:hidden}
iframe{
  display:block;
  width:100%;
  height:100%;
  border:0;
  background:#08080d
}
</style>
</head>
<body>
<iframe
  title="${htmlEscape(name)}"
  src="${workerUrl}"
  loading="eager"
  referrerpolicy="strict-origin-when-cross-origin">
</iframe>
</body>
</html>`;
}

async function updateSitemap(env, slug, published) {
  const sitemapPath = "sitemap.xml";
  const pageUrl = SITE_ORIGIN + "/tools/" + slug + "/";
  const existing = await githubGetFile(env, sitemapPath);

  let xml = existing
    ? existing.content
    : '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n';

  const escapedUrl = pageUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const entryPattern = new RegExp(
    "<url>\\s*<loc>\\s*" + escapedUrl + "\\s*</loc>[\\s\\S]*?</url>\\s*",
    "g"
  );

  xml = xml.replace(entryPattern, "");

  if (published) {
    const entry =
      "  <url>\n" +
      "    <loc>" + xmlEscape(pageUrl) + "</loc>\n" +
      "    <lastmod>" + new Date().toISOString().slice(0, 10) + "</lastmod>\n" +
      "    <changefreq>monthly</changefreq>\n" +
      "    <priority>0.8</priority>\n" +
      "  </url>\n";

    if (/<\/urlset>/i.test(xml)) {
      xml = xml.replace(/<\/urlset>/i, entry + "</urlset>");
    } else {
      throw new Error("sitemap.xml is missing its closing urlset element.");
    }
  }

  await githubPutFile(
    env,
    sitemapPath,
    xml,
    (published ? "Add" : "Remove") + " Toolz sitemap entry: " + slug
  );

  return true;
}

async function publishToolToGitHub(env, tool) {
  if (!env.GITHUB_TOKEN) {
    throw new Error("GitHub publishing is not configured. Add the GITHUB_TOKEN Worker secret.");
  }

  const wrapperPath = "tools/" + tool.slug + "/index.html";

  await githubPutFile(
    env,
    wrapperPath,
    makeToolWrapper(tool.slug, tool.name, tool.description),
    "Publish Toolz page: " + tool.slug
  );

  await updateSitemap(env, tool.slug, true);

  return {
    wrapper: SITE_ORIGIN + "/tools/" + tool.slug + "/",
    maintenanceIntegrated: true,
    sitemap: true
  };
}

async function removeToolFromGitHub(env, slug, removeWrapper = false) {
  if (!env.GITHUB_TOKEN) {
    throw new Error("GitHub publishing is not configured. Add the GITHUB_TOKEN Worker secret.");
  }

  await updateSitemap(env, slug, false);

  if (removeWrapper) {
    await githubDeleteFile(
      env,
      "tools/" + slug + "/index.html",
      "Remove Toolz page: " + slug
    );
  }

  return true;
}

// ============================================================
// MAINTENANCE HELPERS
// ============================================================

function normalizePagePath(value) {
  if (typeof value !== "string" || !value.startsWith("/") ||
      value.includes("?") || value.includes("#")) {
    return null;
  }

  const normalized = value === "/"
    ? "/"
    : "/" + value.split("/").filter(Boolean).join("/") + "/";

  if (
    normalized.startsWith("/admin/") ||
    normalized === "/admin" ||
    normalized.startsWith("/api/")
  ) {
    return null;
  }

  return normalized;
}

async function getMaintenanceRule(env, pagePath) {
  const siteRule = await env.DB.prepare(
    "SELECT screen_type FROM maintenance_rules WHERE scope='site' AND enabled=1 LIMIT 1"
  ).first();

  if (siteRule) {
    return {
      active: true,
      scope: "site",
      screenType: siteRule.screen_type
    };
  }

  const pageRule = await env.DB.prepare(
    "SELECT screen_type FROM maintenance_rules WHERE scope='page' AND enabled=1 AND page_path=? LIMIT 1"
  ).bind(pagePath).first();

  if (pageRule) {
    return {
      active: true,
      scope: "page",
      screenType: pageRule.screen_type
    };
  }

  return { active: false };
}


// ============================================================
// WEB PUSH (RFC 8291 + VAPID / ES256)
// ============================================================
const VAPID_PUBLIC_KEY = "BF73EIAvlNOBpMXN2df9Vfw9hXTSuaKXutT33j4Us27LCTpzCxLxfGPGrCHhirzYHqkHJfpqzeP9ZVSY0xBrfCA";
function b64urlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function b64urlDecode(value) {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}
function concatBytes(...arrays) {
  const length = arrays.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(length);
  let offset = 0;
  for (const array of arrays) { out.set(array, offset); offset += array.length; }
  return out;
}
async function hmacSha256(keyBytes, data) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, data));
}
async function hkdfExpand(prk, info, length) {
  const blocks = [];
  let previous = new Uint8Array(0), total = 0, counter = 1;
  while (total < length) {
    previous = await hmacSha256(prk, concatBytes(previous, info, new Uint8Array([counter++])));
    blocks.push(previous); total += previous.length;
  }
  return concatBytes(...blocks).slice(0, length);
}
async function vapidAuthorization(endpoint, env) {
  if (!env.VAPID_PRIVATE_JWK) throw new Error("VAPID_PRIVATE_JWK is not configured.");
  const jwk = JSON.parse(env.VAPID_PRIVATE_JWK);
  const publicKey = VAPID_PUBLIC_KEY;
  if (!publicKey || !jwk.d || !jwk.x || !jwk.y) throw new Error("VAPID keys are incomplete.");
  const audience = new URL(endpoint).origin;
  const header = b64urlEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64urlEncode(enc.encode(JSON.stringify({ aud: audience, exp: now() + 43200, sub: "mailto:privacy@toolz.run.place" })));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned)));
  return "vapid t=" + unsigned + "." + b64urlEncode(signature) + ", k=" + publicKey;
}
async function encryptPushPayload(subscription, payload) {
  const clientPublic = b64urlDecode(subscription.keys.p256dh);
  const authSecret = b64urlDecode(subscription.keys.auth);
  const receiverKey = await crypto.subtle.importKey("raw", clientPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const senderKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const sharedSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: receiverKey }, senderKeys.privateKey, 256));
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey("raw", senderKeys.publicKey));
  const prkKey = await hmacSha256(authSecret, sharedSecret);
  const keyInfo = concatBytes(enc.encode("WebPush: info\0"), clientPublic, senderPublic);
  const inputKeyMaterial = await hkdfExpand(prkKey, keyInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmacSha256(salt, inputKeyMaterial);
  const cek = await hkdfExpand(prk, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdfExpand(prk, enc.encode("Content-Encoding: nonce\0"), 12);
  const plain = concatBytes(enc.encode(JSON.stringify(payload)), new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, aesKey, plain));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return concatBytes(salt, rs, new Uint8Array([senderPublic.length]), senderPublic, cipher);
}
async function sendPushToSubscription(env, row, payload) {
  const endpoint = new URL(row.endpoint);
  const host = endpoint.hostname.toLowerCase();
  const allowed = host === "fcm.googleapis.com" ||
    host.endsWith(".push.services.mozilla.com") ||
    host.endsWith(".notify.windows.com") ||
    host === "web.push.apple.com" ||
    host.endsWith(".push.apple.com");
  if (endpoint.protocol !== "https:" || !allowed || endpoint.username || endpoint.password) return false;
  const subscription = { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } };
  const body = await encryptPushPayload(subscription, payload);
  const response = await fetch(row.endpoint, {
    method: "POST",
    headers: {
      "Authorization": await vapidAuthorization(row.endpoint, env),
      "TTL": "86400",
      "Urgency": "normal",
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream"
    },
    body
  });
  if (response.status === 404 || response.status === 410) {
    await env.DB.prepare("DELETE FROM feedback_push_subscriptions WHERE endpoint=?").bind(row.endpoint).run();
    return false;
  }
  return response.ok;
}
async function notifyFeedbackVisitor(env, feedback, reply) {
  if (!env.VAPID_PRIVATE_JWK) return 0;
  const rows = await env.DB.prepare("SELECT endpoint,p256dh,auth FROM feedback_push_subscriptions WHERE visitor_hash=?").bind(feedback.visitor_hash).all();
  let sent = 0;
  for (const row of rows.results || []) {
    try {
      if (await sendPushToSubscription(env, row, {
        title: "Toolz replied",
        body: "A reply to your feedback is ready.",
        url: ORIGIN + "/" + encodeURIComponent(feedback.tool_slug) + "/?feedback=replies"
      })) sent++;
    } catch (error) {
      console.error("FEEDBACK_PUSH_ERROR:", error?.message || error);
    }
  }
  return sent;
}

// ============================================================
// WHATSAPP WEBHOOK BRIDGE
// Read-only owner commands for the first rollout.
// ============================================================

function whatsappConstantTimeEqual(a, b) {
  const left = enc.encode(String(a || ""));
  const right = enc.encode(String(b || ""));
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    diff |= (left[i] || 0) ^ (right[i] || 0);
  }
  return diff === 0;
}

async function verifyWhatsAppSignature(rawBody, signature, appSecret) {
  if (!signature || !/^sha256=[a-f0-9]{64}$/i.test(signature) || !appSecret) return false;
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(rawBody)));
  const expected = "sha256=" + [...digest].map(x => x.toString(16).padStart(2, "0")).join("");
  return whatsappConstantTimeEqual(signature.toLowerCase(), expected);
}

async function sendWhatsAppText(env, recipient, message) {
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    throw new Error("WhatsApp sending secrets are not configured.");
  }
  const version = /^v\d+\.\d+$/.test(env.WHATSAPP_GRAPH_VERSION || "")
    ? env.WHATSAPP_GRAPH_VERSION
    : "v27.0";
  const response = await fetch(
    "https://graph.facebook.com/" + version + "/" + env.WHATSAPP_PHONE_NUMBER_ID + "/messages",
    {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.WHATSAPP_ACCESS_TOKEN,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "text",
        text: { preview_url: false, body: String(message).slice(0, 3500) }
      })
    }
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("WHATSAPP_SEND_FAILED:", response.status, detail.slice(0, 500));
    throw new Error("WhatsApp reply could not be sent.");
  }
  return true;
}

async function sendWhatsAppInteractive(env, recipient, interactive) {
  const version = /^v\d+\.\d+$/.test(env.WHATSAPP_GRAPH_VERSION || "") ? env.WHATSAPP_GRAPH_VERSION : "v27.0";
  const response = await fetch("https://graph.facebook.com/" + version + "/" + env.WHATSAPP_PHONE_NUMBER_ID + "/messages", {
    method: "POST", headers: { "Authorization": "Bearer " + env.WHATSAPP_ACCESS_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: recipient, type: "interactive", interactive })
  });
  if (!response.ok) { const detail = await response.text().catch(() => ""); console.error("WHATSAPP_INTERACTIVE_SEND_FAILED", response.status, detail.slice(0,300)); throw new Error("WhatsApp menu send failed."); }
}
async function sendWhatsAppMenu(env, to, title, body, rows) {
  const safe = rows.slice(0,10).map(r=>({id:String(r.id).slice(0,200),title:String(r.title).slice(0,24),...(r.description?{description:String(r.description).slice(0,72)}:{})}));
  if(!safe.length)safe.push({id:"nav:home",title:"Main menu"});
  return sendWhatsAppInteractive(env,to,{type:"list",header:{type:"text",text:title.slice(0,60)},body:{text:body.slice(0,1024)},footer:{text:"TOOLZ CMS · Secure admin menu"},action:{button:"Select an option",sections:[{title:"CMS menu",rows:safe}]}});
}
async function sendWhatsAppButtons(env,to,body,buttons) {
  return sendWhatsAppInteractive(env,to,{type:"button",body:{text:body.slice(0,1024)},action:{buttons:buttons.slice(0,3).map(b=>({type:"reply",reply:{id:String(b.id).slice(0,256),title:String(b.title).slice(0,20)}}))}});
}
async function whatsappHomeMenu(env,to,admin) {
  const rows=[
    {id:"nav:dashboard",title:"📊 Dashboard",description:"Website and CMS overview"},
    {id:"nav:tools",title:"🧰 Tools Manager",description:"Browse and manage tools"},
    {id:"nav:feedback",title:"💬 Feedback",description:"Review visitor feedback"},
    {id:"nav:links",title:"🔗 Short Links",description:"Manage short links"},
    {id:"nav:maintenance",title:"🛠 Maintenance",description:"Site and page availability"},
    ...(admin.role==="owner"?[{id:"nav:admins",title:"👥 Admin Accounts",description:"Administrator access"}]:[]),
    {id:"nav:help",title:"❔ Help",description:"How to use this menu"}
  ];
  return sendWhatsAppMenu(env,to,"✦ TOOLZ CMS STUDIO","Welcome. Select a section below. No command words are needed.",rows);
}
async function whatsappMenuSelection(env,to,admin,id) {
  if(!id||id==="nav:home")return whatsappHomeMenu(env,to,admin);
  if(id==="nav:help")return sendWhatsAppMenu(env,to,"Help & Guide","Navigate using the interactive lists and buttons. The system will request text only when a field value is required.",[{id:"nav:home",title:"← Main menu"},{id:"nav:tools",title:"Tools Manager"},{id:"nav:feedback",title:"Feedback"}]);
  if(id==="nav:dashboard"){
    const t=await env.DB.prepare("SELECT COUNT(*) total,SUM(CASE WHEN published=1 THEN 1 ELSE 0 END) published FROM tools").first();
    const f=await env.DB.prepare("SELECT COUNT(*) total,SUM(CASE WHEN status='new' THEN 1 ELSE 0 END) fresh,ROUND(AVG(rating),2) average FROM feedback").first();
    const m=await env.DB.prepare("SELECT enabled FROM maintenance_rules WHERE scope='site' LIMIT 1").first();
    return sendWhatsAppMenu(env,to,"📊 CMS Dashboard","TOOLS: "+Number(t?.total||0)+" total · "+Number(t?.published||0)+" published\nFEEDBACK: "+Number(f?.total||0)+" total · "+Number(f?.fresh||0)+" new · "+Number(f?.average||0)+"/5 avg\nSITE: "+(m?.enabled?"Maintenance ON":"Online"),[{id:"nav:tools",title:"Manage tools"},{id:"nav:feedback",title:"View feedback"},{id:"nav:home",title:"← Main menu"}]);
  }
  if(id==="nav:tools"){
    const q=await env.DB.prepare("SELECT name,slug,published,category FROM tools ORDER BY updated_at DESC LIMIT 7").all();
    const rows=(q.results||[]).map(t=>({id:"tool:"+t.slug,title:(t.published?"🟢 ":"⚪ ")+t.name,description:t.category+" · "+(t.published?"Published":"Hidden")}));
    rows.push({id:"tool:create",title:"➕ Create tool",description:"Guided HTML draft setup"},{id:"nav:home",title:"← Main menu"});
    return sendWhatsAppMenu(env,to,"🧰 Tools Manager","Select a tool or create a draft.",rows);
  }
  if(id==="tool:create"){await saveWhatsAppCmsSession(env,to,"tool_create",{step:"name"});return sendWhatsAppButtons(env,to,"Create a new Toolz draft. Step 1 of 4: send the tool name.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
  if(id.startsWith("tool:edit:")){
    const slug=id.slice(10),t=await env.DB.prepare("SELECT slug,name,description,category FROM tools WHERE slug=?").bind(slug).first();if(!t)return sendWhatsAppText(env,to,"Tool not found.");
    await saveWhatsAppCmsSession(env,to,"tool_edit",{slug,name:t.name,description:t.description,step:"name"});
    return sendWhatsAppButtons(env,to,"Edit "+slug+". Step 1 of 3: send the new name.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id.startsWith("askdelete:link:")){const slug=id.slice(15);return sendWhatsAppButtons(env,to,"Permanently delete short link "+slug+"?",[{id:"delete:link:"+slug,title:"Confirm delete"},{id:"nav:links",title:"Cancel"}]);}
  if(id.startsWith("askdelete:feedback:")){const n=Number(id.slice(19));return sendWhatsAppButtons(env,to,"Permanently delete feedback #"+n+"?",[{id:"delete:feedback:"+n,title:"Confirm delete"},{id:"nav:feedback",title:"Cancel"}]);}
  if(id.startsWith("askdelete:")){
    const slug=id.slice(10);return sendWhatsAppButtons(env,to,"Permanently delete tool "+slug+" and its public page?",[{id:"delete:tool:"+slug,title:"Confirm delete"},{id:"nav:tools",title:"Cancel"}]);
  }
  if(id.startsWith("delete:tool:")){
    const slug=id.slice(12),t=await env.DB.prepare("SELECT slug FROM tools WHERE slug=?").bind(slug).first();if(!t)return sendWhatsAppText(env,to,"Tool not found.");
    await env.DB.prepare("DELETE FROM tools WHERE slug=?").bind(slug).run();try{await removeToolFromGitHub(env,slug,true);}catch(e){console.error("WHATSAPP_TOOL_DELETE_SYNC_ERROR",e?.message||e);return sendWhatsAppText(env,to,"Tool deleted from CMS, but public cleanup failed. Check Worker logs.");}
    return sendWhatsAppButtons(env,to,"Tool "+slug+" deleted.",[{id:"nav:tools",title:"Tools"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id.startsWith("tool:")){
    const slug=id.slice(5),t=await env.DB.prepare("SELECT name,slug,description,category,published,updated_at FROM tools WHERE slug=?").bind(slug).first();
    if(!t)return sendWhatsAppButtons(env,to,"Tool not found.",[{id:"nav:tools",title:"Back to tools"},{id:"nav:home",title:"Main menu"}]);
    return sendWhatsAppMenu(env,to,t.name+" ["+slug+"]","Category: "+t.category+"\nStatus: "+(t.published?"Published":"Hidden")+"\nUpdated: "+new Date(Number(t.updated_at||0)*1000).toISOString().slice(0,10)+"\n"+String(t.description||"").slice(0,300),[{id:(t.published?"askhide:":"askshow:")+slug,title:t.published?"Hide tool":"Publish tool"},{id:"tool:edit:"+slug,title:"Edit details"},{id:"askdelete:"+slug,title:"Delete tool"},{id:"nav:tools",title:"← Tools"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id.startsWith("askhide:")||id.startsWith("askshow:")){
    const action=id.startsWith("askhide:")?"hide":"show",slug=id.slice(8);
    const result=await requestWhatsAppToolAction(env,to,slug,action),match=result.match(/CONFIRM ([A-F0-9]{8})/);
    if(!match)return sendWhatsAppButtons(env,to,result,[{id:"nav:tools",title:"Tools"},{id:"nav:home",title:"Main menu"}]);
    return sendWhatsAppButtons(env,to,"Confirm "+action.toUpperCase()+" for "+slug+"? This changes the public website. The request expires in 5 minutes.",[{id:"confirm:"+match[1],title:"Yes, confirm"},{id:"cancel:"+match[1],title:"Cancel"}]);
  }
  if(id.startsWith("confirm:")){
    const result=await confirmWhatsAppToolAction(env,to,admin,id.slice(8));
    return sendWhatsAppButtons(env,to,result,[{id:"nav:tools",title:"Tools"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id.startsWith("cancel:")){
    await env.DB.prepare("UPDATE whatsapp_tool_action_confirmations SET used_at=? WHERE id=? AND sender_wa_id=? AND used_at IS NULL").bind(now(),id.slice(7),to).run();
    return sendWhatsAppButtons(env,to,"Cancelled. No website change was made.",[{id:"nav:tools",title:"Tools"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id==="nav:feedback"){
    const q=await env.DB.prepare("SELECT id,tool_name,rating,status,comment FROM feedback ORDER BY created_at DESC LIMIT 9").all();
    const rows=(q.results||[]).map(f=>({id:"feedback:"+f.id,title:"#"+f.id+" "+String(f.tool_name||"Tool").slice(0,14),description:f.rating+"/5 · "+f.status+" · "+String(f.comment||"").slice(0,35)}));
    rows.push({id:"nav:home",title:"← Main menu"});
    return sendWhatsAppMenu(env,to,"💬 Feedback Manager","Select feedback to review.",rows);
  }
  if(id.startsWith("feedback:")){
    const n=Number(id.slice(9)),f=await env.DB.prepare("SELECT id,tool_name,rating,status,comment,reply FROM feedback WHERE id=?").bind(n).first();
    if(!f)return sendWhatsAppButtons(env,to,"Feedback not found.",[{id:"nav:feedback",title:"Feedback list"},{id:"nav:home",title:"Main menu"}]);
    return sendWhatsAppMenu(env,to,"Feedback #"+n,String(f.tool_name||"Tool")+" · "+f.rating+"/5 · "+f.status+"\\n"+String(f.comment||"(No comment)")+"\\nReply: "+String(f.reply||"(No reply)"),[{id:"feedbackreply:"+n,title:"Reply to visitor"},{id:"feedbackstatus:"+n+":reviewed",title:"Mark reviewed"},{id:"feedbackstatus:"+n+":archived",title:"Archive"},{id:"feedbackstatus:"+n+":new",title:"Mark new"},{id:"askdelete:feedback:"+n,title:"Delete feedback"},{id:"nav:feedback",title:"← Feedback list"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id.startsWith("feedbackreply:")){const n=Number(id.slice(14)),f=await env.DB.prepare("SELECT id FROM feedback WHERE id=?").bind(n).first();if(!f)return sendWhatsAppText(env,to,"Feedback not found.");await saveWhatsAppCmsSession(env,to,"feedback_reply",{id:n});return sendWhatsAppButtons(env,to,"Send your reply for feedback #"+n+". The visitor notification will be attempted.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
  if(id==="flow:cancel"){await env.DB.prepare("DELETE FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).run();return whatsappHomeMenu(env,to,admin);}
  if(id.startsWith("askdelete:feedback:")){const n=Number(id.slice(19));return sendWhatsAppButtons(env,to,"Permanently delete feedback #"+n+"?",[{id:"delete:feedback:"+n,title:"Confirm delete"},{id:"nav:feedback",title:"Cancel"}]);}
  if(id.startsWith("delete:feedback:")){const n=Number(id.slice(16)),r=await env.DB.prepare("DELETE FROM feedback WHERE id=?").bind(n).run();return sendWhatsAppButtons(env,to,r.meta?.changes?"Feedback #"+n+" deleted.":"Feedback not found.",[{id:"nav:feedback",title:"Feedback list"},{id:"nav:home",title:"Main menu"}]);}
  if(id.startsWith("feedbackstatus:")){
    const p=id.split(":"),n=Number(p[1]),status=p[2];
    if(!Number.isSafeInteger(n)||!["new","reviewed","archived"].includes(status))return whatsappHomeMenu(env,to,admin);
    const r=await env.DB.prepare("UPDATE feedback SET status=? WHERE id=?").bind(status,n).run();
    return sendWhatsAppButtons(env,to,r.meta?.changes?"Feedback #"+n+" updated to "+status+".":"Feedback not found.",[{id:"nav:feedback",title:"Feedback"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id==="nav:links"){
    if(!env.LINK_DB)return sendWhatsAppText(env,to,"Short link database is unavailable.");
    const q=await env.LINK_DB.prepare("SELECT slug,destination_url,is_active,click_count FROM links ORDER BY created_at DESC LIMIT 7").all();
    const rows=(q.results||[]).map(l=>({id:"link:"+l.slug,title:(l.is_active?"🟢 ":"⚪ ")+l.slug,description:String(l.destination_url||"").slice(0,45)+" · "+Number(l.click_count||0)+" clicks"}));
    rows.push({id:"link:create",title:"➕ Create short link",description:"Create a link with guided steps"},{id:"nav:home",title:"← Main menu"});
    return sendWhatsAppMenu(env,to,"🔗 Short Links","Select a link or create one.",rows);
  }
  if(id==="link:create"){if(!env.LINK_DB)return sendWhatsAppText(env,to,"Short link database is unavailable.");await saveWhatsAppCmsSession(env,to,"link_create",{step:"url"});return sendWhatsAppButtons(env,to,"Send the destination URL for your new short link.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
  if(id.startsWith("link:edit:")){
    const slug=id.slice(10),l=await env.LINK_DB.prepare("SELECT slug FROM links WHERE slug=?").bind(slug).first();if(!l)return sendWhatsAppText(env,to,"Short link not found.");
    await saveWhatsAppCmsSession(env,to,"link_edit",{slug});return sendWhatsAppButtons(env,to,"Send the new destination URL for "+slug+".",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id.startsWith("askdelete:link:")){
    const slug=id.slice(15);return sendWhatsAppButtons(env,to,"Permanently delete short link "+slug+"?",[{id:"delete:link:"+slug,title:"Confirm delete"},{id:"nav:links",title:"Cancel"}]);
  }
  if(id.startsWith("delete:link:")){
    const slug=id.slice(12),r=await env.LINK_DB.prepare("DELETE FROM links WHERE slug=?").bind(slug).run();if(r.meta?.changes)await env.LINK_DB.prepare("DELETE FROM unlock_attempts WHERE slug=?").bind(slug).run();
    return sendWhatsAppButtons(env,to,r.meta?.changes?"Short link "+slug+" deleted.":"Short link not found.",[{id:"nav:links",title:"Short links"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id.startsWith("link:")){
    const slug=id.slice(5),l=await env.LINK_DB.prepare("SELECT slug,destination_url,is_active,click_count FROM links WHERE slug=?").bind(slug).first();if(!l)return sendWhatsAppButtons(env,to,"Link not found.",[{id:"nav:links",title:"Links"},{id:"nav:home",title:"Main menu"}]);
    return sendWhatsAppButtons(env,to,l.slug+"\n"+l.destination_url+"\nStatus: "+(l.is_active?"Active":"Revoked")+" · Clicks: "+l.click_count,[{id:"linktoggle:"+slug+":"+(l.is_active?"0":"1"),title:l.is_active?"Revoke":"Activate"},{id:"link:edit:"+slug,title:"Edit destination"},{id:"askdelete:link:"+slug,title:"Delete link"}]);
  }
  if(id.startsWith("linktoggle:")){
    const p=id.split(":"),active=p[2]==="1",r=await env.LINK_DB.prepare("UPDATE links SET is_active=? WHERE slug=?").bind(active?1:0,p[1]).run();
    return sendWhatsAppButtons(env,to,r.meta?.changes?"Link "+p[1]+" is now "+(active?"active":"revoked")+".":"Link not found.",[{id:"nav:links",title:"Links"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id==="nav:maintenance"){
    if(admin.role!=="owner")return sendWhatsAppText(env,to,"Owner access required.");
    const site=await env.DB.prepare("SELECT enabled FROM maintenance_rules WHERE scope='site' LIMIT 1").first();
    const pages=await env.DB.prepare("SELECT id,page_path,enabled FROM maintenance_rules WHERE scope='page' ORDER BY page_path LIMIT 7").all();
    const rows=[{id:"maint:page:add",title:"➕ Add page rule",description:"Enable maintenance on a public page"}];
    for(const p of (pages.results||[]))rows.push({id:"maint:page:"+p.id,title:(p.enabled?"🟢 ":"⚪ ")+p.page_path,description:"Select to remove page rule"});
    rows.push({id:"maint:site:"+((site?.enabled)?0:1),title:site?.enabled?"Disable site maintenance":"Enable site maintenance"},{id:"nav:home",title:"← Main menu"});
    return sendWhatsAppMenu(env,to,"🛠 Maintenance","Site maintenance: "+(site?.enabled?"ON":"OFF")+".",rows);
  }
  if(id==="maint:page:add"){if(admin.role!=="owner")return sendWhatsAppText(env,to,"Owner access required.");await saveWhatsAppCmsSession(env,to,"maintenance_page",{});return sendWhatsAppButtons(env,to,"Send a public page path such as /about/ or /contact.html.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
  if(id.startsWith("maint:page:confirm:")){if(admin.role!=="owner")return sendWhatsAppText(env,to,"Owner access required.");const n=Number(id.slice(19)),p=await env.DB.prepare("SELECT id,page_path FROM maintenance_rules WHERE id=? AND scope='page'").bind(n).first();if(!p)return sendWhatsAppText(env,to,"Page rule not found.");await env.DB.prepare("DELETE FROM maintenance_rules WHERE id=? AND scope='page'").bind(n).run();return sendWhatsAppButtons(env,to,"Page rule removed for "+p.page_path+".",[{id:"nav:maintenance",title:"Maintenance"},{id:"nav:home",title:"Main menu"}]);}
  if(id.startsWith("maint:page:")){if(admin.role!=="owner")return sendWhatsAppText(env,to,"Owner access required.");const n=Number(id.slice(11)),p=await env.DB.prepare("SELECT id,page_path FROM maintenance_rules WHERE id=? AND scope='page'").bind(n).first();if(!p)return sendWhatsAppText(env,to,"Page rule not found.");return sendWhatsAppButtons(env,to,"Remove page maintenance for "+p.page_path+"?",[{id:"maint:page:confirm:"+n,title:"Confirm remove"},{id:"nav:maintenance",title:"Cancel"}]);}
  if(id.startsWith("maint:site:")){
    if(admin.role!=="owner")return sendWhatsAppText(env,to,"Owner access required.");
    const enabled=id.endsWith(":1");
    await env.DB.prepare("INSERT INTO maintenance_rules (scope,page_path,screen_type,enabled,created_by,created_at,updated_at) VALUES ('site',NULL,'maintenance',?,?,?,?) ON CONFLICT(scope) WHERE scope='site' DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at").bind(enabled?1:0,admin.id,now(),now()).run();
    return sendWhatsAppButtons(env,to,"Full-site maintenance is now "+(enabled?"ON":"OFF")+".",[{id:"nav:maintenance",title:"Maintenance"},{id:"nav:home",title:"Main menu"}]);
  }
  if(id==="nav:admins"){
    if(admin.role!=="owner")return sendWhatsAppText(env,to,"Owner access required.");
    const q=await env.DB.prepare("SELECT username,role FROM admins ORDER BY username LIMIT 9").all();
    const rows=(q.results||[]).map(a=>({id:"admin:"+a.username,title:a.username,description:a.role}));
    rows.push({id:"nav:home",title:"← Main menu"});
    return sendWhatsAppMenu(env,to,"👥 Admin Accounts","Administrator list.",rows);
  }
  if(id.startsWith("admin:remove:confirm:")){if(admin.role!=="owner")return sendWhatsAppText(env,to,"Owner access required.");const username=id.slice(21),target=await env.DB.prepare("SELECT id,role FROM admins WHERE username=?").bind(username).first();if(!target)return sendWhatsAppText(env,to,"Admin not found.");if(Number(target.id)===Number(admin.id))return sendWhatsAppText(env,to,"You cannot remove your own account.");const owners=await env.DB.prepare("SELECT COUNT(*) total FROM admins WHERE role='owner'").first();if(target.role==="owner"&&Number(owners?.total||0)<=1)return sendWhatsAppText(env,to,"At least one owner must remain.");await env.DB.prepare("DELETE FROM admin_sessions WHERE admin_id=?").bind(target.id).run();await env.DB.prepare("DELETE FROM admins WHERE id=?").bind(target.id).run();return sendWhatsAppButtons(env,to,"Admin "+username+" removed. Active sessions revoked.",[{id:"nav:admins",title:"Admin accounts"},{id:"nav:home",title:"Main menu"}]);}
  if(id.startsWith("admin:remove:")&&!id.startsWith("admin:remove:confirm:")){const username=id.slice(13);return sendWhatsAppButtons(env,to,"Confirm removal of "+username+"? All active sessions will be revoked.",[{id:"admin:remove:confirm:"+username,title:"Confirm remove"},{id:"nav:admins",title:"Cancel"}]);}
  if(id.startsWith("admin:")){const username=id.slice(6);return sendWhatsAppButtons(env,to,"Admin: "+username+"\nRemove this account and revoke its sessions?",[{id:"admin:remove:"+username,title:"Remove admin"},{id:"nav:admins",title:"← Admin list"},{id:"nav:home",title:"Main menu"}]);}
  return whatsappHomeMenu(env,to,admin);
}

async function saveWhatsAppCmsSession(env,sender,flow,payload){const t=now();await env.DB.prepare("INSERT INTO whatsapp_cms_sessions (sender_wa_id,flow,step,payload,created_at,updated_at,expires_at) VALUES (?,?, 'input', ?,?,?,?) ON CONFLICT(sender_wa_id) DO UPDATE SET flow=excluded.flow,payload=excluded.payload,updated_at=excluded.updated_at,expires_at=excluded.expires_at").bind(sender,flow,JSON.stringify(payload),t,t,t+1800).run();}
async function processWhatsAppCmsText(env,to,admin,value){const r=await env.DB.prepare("SELECT flow,payload,expires_at FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).first();if(!r)return false;if(Number(r.expires_at)<=now()){await env.DB.prepare("DELETE FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).run();return sendWhatsAppText(env,to,"Form expired. Open the menu and start again.");}const d=JSON.parse(r.payload||"{}"),rawInput=String(value||"").trim(),reply=String(value||"").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g," ").trim().slice(0,1000);if(r.flow==="tool_create"&&d.step==="name"){d.name=rawInput.slice(0,90);await saveWhatsAppCmsSession(env,to,"tool_create",{...d,step:"description"});return sendWhatsAppButtons(env,to,"Name saved. Send a short description (max 240 characters).",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="tool_create"&&d.step==="description"){d.description=rawInput.slice(0,240);await saveWhatsAppCmsSession(env,to,"tool_create",{...d,step:"category"});return sendWhatsAppButtons(env,to,"Description saved. Send the category, e.g. PDF Tools, Images or Utilities.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="tool_create"&&d.step==="category"){d.category=rawInput.slice(0,40);await saveWhatsAppCmsSession(env,to,"tool_create",{...d,step:"html"});return sendWhatsAppButtons(env,to,"Category saved. Now paste the HTML source (max 3,800 characters). Larger files must be uploaded through Admin Studio.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="tool_create"&&d.step==="html"){if(rawInput.length>3800)return sendWhatsAppText(env,to,"HTML is too long. Keep it under 3,800 characters or use Admin Studio for a larger file.");const slug=slugify(d.name);if(!validSlug(slug))return sendWhatsAppText(env,to,"Invalid tool name. Cancel and restart with a simpler name.");const exists=await env.DB.prepare("SELECT id FROM tools WHERE slug=?").bind(slug).first();if(exists)return sendWhatsAppText(env,to,"A tool with that name already exists. Cancel and restart with a different name.");await env.DB.prepare("INSERT INTO tools (slug,name,description,category,icon,html,published,created_by,updated_at,created_at) VALUES (?,?,?,?,?,?,0,?,?,?)").bind(slug,d.name,d.description,d.category||"Utilities","🧰",rawInput,admin.id,now(),now()).run();await env.DB.prepare("DELETE FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).run();return sendWhatsAppButtons(env,to,"Draft created: "+d.name+" ["+slug+"]. It is unpublished. Review and publish it from the tool menu.",[{id:"tool:"+slug,title:"View tool"},{id:"nav:tools",title:"Tools"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="link_create"&&d.step==="url"){let raw=String(value||"").trim();if(!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw))raw="https://"+raw;const destination=safeLinkDestination(raw);if(!destination)return sendWhatsAppText(env,to,"Invalid URL. Start again from Short Links.");await saveWhatsAppCmsSession(env,to,"link_create",{destination,step:"alias"});return sendWhatsAppButtons(env,to,"Destination saved. Send a custom short code (3-30 letters, numbers, _ or -), or AUTO.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="link_create"&&d.step==="alias"){const alias=String(value||"").trim().toUpperCase()==="AUTO"?"":String(value||"").trim();if(alias&&!/^[A-Za-z0-9_-]{3,30}$/.test(alias))return sendWhatsAppText(env,to,"Invalid code. Send 3-30 letters, numbers, _ or -, or AUTO.");const slug=alias||randomLinkCode(),id=linkB64Url(crypto.getRandomValues(new Uint8Array(16)));try{await env.LINK_DB.prepare("INSERT INTO links (id,slug,destination_url,password_salt,password_hash,created_at,expires_at) VALUES (?,?,?,NULL,NULL,?,NULL)").bind(id,slug,d.destination,now()).run();}catch(e){return sendWhatsAppText(env,to,"That short code is already taken. Start again with another code.");}await env.DB.prepare("DELETE FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).run();return sendWhatsAppButtons(env,to,"Short link created: https://toolz-link-api.lakninduk.workers.dev/s/"+slug,[{id:"link:"+slug,title:"View link"},{id:"nav:links",title:"Short links"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="tool_edit"&&d.step==="name"){d.name=rawInput.slice(0,90);await saveWhatsAppCmsSession(env,to,"tool_edit",{...d,step:"description"});return sendWhatsAppButtons(env,to,"Name saved. Send the new description.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="tool_edit"&&d.step==="description"){d.description=rawInput.slice(0,240);await saveWhatsAppCmsSession(env,to,"tool_edit",{...d,step:"category"});return sendWhatsAppButtons(env,to,"Description saved. Send the new category.",[{id:"flow:cancel",title:"Cancel"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="tool_edit"&&d.step==="category"){const res=await env.DB.prepare("UPDATE tools SET name=?,description=?,category=?,updated_at=? WHERE slug=?").bind(d.name,d.description,rawInput.slice(0,40),now(),d.slug).run();await env.DB.prepare("DELETE FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).run();if(!res.meta?.changes)return sendWhatsAppText(env,to,"Tool not found.");const p=await env.DB.prepare("SELECT published FROM tools WHERE slug=?").bind(d.slug).first();let msg="Draft updated.";if(p?.published){const t=await env.DB.prepare("SELECT slug,name,description FROM tools WHERE slug=?").bind(d.slug).first();try{await publishToolToGitHub(env,t);msg="Public page and sitemap synchronized.";}catch(e){msg="CMS updated, but GitHub sync failed. Check Worker logs.";}}return sendWhatsAppButtons(env,to,"Tool updated. "+msg,[{id:"tool:"+d.slug,title:"View tool"},{id:"nav:tools",title:"Tools"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="link_edit"){let raw=rawInput;if(!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw))raw="https://"+raw;const dest=safeLinkDestination(raw);if(!dest)return sendWhatsAppText(env,to,"Invalid URL. Send a valid HTTP or HTTPS URL.");const res=await env.LINK_DB.prepare("UPDATE links SET destination_url=? WHERE slug=?").bind(dest,d.slug).run();await env.DB.prepare("DELETE FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).run();return sendWhatsAppButtons(env,to,res.meta?.changes?"Destination updated.":"Link not found.",[{id:"link:"+d.slug,title:"View link"},{id:"nav:links",title:"Short links"}]);}
if(r.flow==="maintenance_page"){const path=normalizePagePath(rawInput);if(!path)return sendWhatsAppText(env,to,"Invalid public path. Use a path such as /about/ or /contact.html.");await env.DB.prepare("INSERT INTO maintenance_rules (scope,page_path,screen_type,enabled,created_by,created_at,updated_at) VALUES ('page',?,'maintenance',1,?,?,?) ON CONFLICT(page_path) WHERE scope='page' DO UPDATE SET screen_type='maintenance',enabled=1,updated_at=excluded.updated_at").bind(path,admin.id,now(),now()).run();await env.DB.prepare("DELETE FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).run();return sendWhatsAppButtons(env,to,"Page maintenance enabled for "+path+".",[{id:"nav:maintenance",title:"Maintenance"},{id:"nav:home",title:"Main menu"}]);}
if(r.flow==="feedback_reply"){const target=await env.DB.prepare("SELECT visitor_hash,tool_slug FROM feedback WHERE id=?").bind(d.id).first();if(!target){await env.DB.prepare("DELETE FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).run();return sendWhatsAppText(env,to,"Feedback not found.");}const result=await env.DB.prepare("UPDATE feedback SET reply=?,replied_at=? WHERE id=?").bind(reply,now(),d.id).run();await env.DB.prepare("DELETE FROM whatsapp_cms_sessions WHERE sender_wa_id=?").bind(to).run();if(result.meta?.changes){const sent=await notifyFeedbackVisitor(env,target,reply);return sendWhatsAppButtons(env,to,"Reply saved. Visitor notifications sent: "+Number(sent||0)+".",[{id:"nav:feedback",title:"Feedback list"},{id:"nav:home",title:"Main menu"}]);}}return sendWhatsAppText(env,to,"Could not complete the current form.");}
async function requestWhatsAppToolAction(env, sender, slug, action) {
  const tool = await env.DB.prepare(
    "SELECT slug,name,published FROM tools WHERE slug=?"
  ).bind(slug).first();
  if (!tool) return "Tool not found: " + slug;
  if (action === "hide" && !tool.published) return "This tool is already hidden.";
  if (action === "show" && tool.published) return "This tool is already published.";

  const code = token(4).toUpperCase();
  await env.DB.prepare(
    "DELETE FROM whatsapp_tool_action_confirmations WHERE sender_wa_id=?"
  ).bind(sender).run();
  await env.DB.prepare(
    "INSERT INTO whatsapp_tool_action_confirmations (id,sender_wa_id,tool_slug,action,requested_at,expires_at) VALUES (?,?,?,?,?,?)"
  ).bind(code, sender, slug, action, now(), now() + 300).run();

  return "Confirmation required\nAction: " + action.toUpperCase() +
    "\nTool: " + tool.name + " [" + slug + "]\n\nReply within 5 minutes with:\nCONFIRM " + code +
    "\n\nNo change has been made yet.";
}

async function confirmWhatsAppToolAction(env, sender, admin, code) {
  const pending = await env.DB.prepare(
    "SELECT id,tool_slug,action FROM whatsapp_tool_action_confirmations WHERE id=? AND sender_wa_id=? AND expires_at>? AND used_at IS NULL"
  ).bind(code, sender, now()).first();
  if (!pending) return "Confirmation code is invalid, expired, or already used.";

  const tool = await env.DB.prepare(
    "SELECT slug,name,published FROM tools WHERE slug=?"
  ).bind(pending.tool_slug).first();
  if (!tool) return "Tool no longer exists. No change was made.";
  if ((pending.action === "hide" && !tool.published) ||
      (pending.action === "show" && tool.published)) {
    return "Tool visibility has already changed. No action was needed.";
  }

  const reserved = await env.DB.prepare(
    "UPDATE whatsapp_tool_action_confirmations SET used_at=? WHERE id=? AND used_at IS NULL"
  ).bind(now(), code).run();
  if (!reserved.meta?.changes) return "This confirmation code has already been used.";

  try {
    if (pending.action === "show") {
      await env.DB.prepare(
        "UPDATE tools SET published=1,updated_at=? WHERE slug=?"
      ).bind(now(), tool.slug).run();
      try {
        await publishToolToGitHub(env, tool);
      } catch (error) {
        await env.DB.prepare(
          "UPDATE tools SET published=0,updated_at=? WHERE slug=?"
        ).bind(now(), tool.slug).run();
        throw error;
      }
    } else {
      await env.DB.prepare(
        "UPDATE tools SET published=0,updated_at=? WHERE slug=?"
      ).bind(now(), tool.slug).run();
      try {
        await removeToolFromGitHub(env, tool.slug, false);
      } catch (error) {
        await env.DB.prepare(
          "UPDATE tools SET published=1,updated_at=? WHERE slug=?"
        ).bind(now(), tool.slug).run();
        throw error;
      }
    }

    await env.DB.prepare(
      "INSERT INTO whatsapp_tool_action_log (sender_wa_id,admin_id,tool_slug,action,result,created_at) VALUES (?,?,?,?,?,?)"
    ).bind(sender, admin.id, tool.slug, pending.action, "success", now()).run();
    return "Success: " + tool.name + " is now " +
      (pending.action === "show" ? "PUBLISHED" : "HIDDEN") + ".";
  } catch (error) {
    console.error("WHATSAPP_TOOL_ACTION_ERROR:", error?.message || error);
    await env.DB.prepare(
      "INSERT INTO whatsapp_tool_action_log (sender_wa_id,admin_id,tool_slug,action,result,created_at) VALUES (?,?,?,?,?,?)"
    ).bind(sender, admin.id, tool.slug, pending.action, "failed", now()).run();
    return "The action could not be completed. The previous visibility setting was restored where possible. Check Worker logs.";
  }
}

async function whatsappCommandReply(env, command, sender, admin) {
  if (command === "HELP") {
    return "Toolz CMS Remote\nCommands:\nHELP - command list\nSTATUS - site and CMS summary\nTOOLS - recent tools\nTOOL slug - inspect a tool\nHIDE slug - request hide confirmation\nSHOW slug - request publish confirmation\nCONFIRM code - confirm a pending action\nFEEDBACK - latest new feedback\n\nHIDE/SHOW require a one-time code valid for 5 minutes. Tool deletion is not available.";
  }

  if (command === "STATUS") {
    const tools = await env.DB.prepare(
      "SELECT COUNT(*) AS total,SUM(CASE WHEN published=1 THEN 1 ELSE 0 END) AS published FROM tools"
    ).first();
    const feedback = await env.DB.prepare(
      "SELECT COUNT(*) AS total,SUM(CASE WHEN status='new' THEN 1 ELSE 0 END) AS new_count FROM feedback"
    ).first();
    const maintenance = await env.DB.prepare(
      "SELECT enabled,screen_type FROM maintenance_rules WHERE scope='site' LIMIT 1"
    ).first();
    return "Toolz CMS Status\nTools: " + Number(tools?.total || 0) +
      " (published: " + Number(tools?.published || 0) + ")" +
      "\nFeedback: " + Number(feedback?.total || 0) +
      " (new: " + Number(feedback?.new_count || 0) + ")" +
      "\nSite maintenance: " + (maintenance?.enabled ? "ON (" + maintenance.screen_type + ")" : "OFF");
  }

  if (command === "TOOLS") {
    const rows = await env.DB.prepare(
      "SELECT name,slug,published FROM tools ORDER BY updated_at DESC LIMIT 10"
    ).all();
    const items = rows.results || [];
    if (!items.length) return "No tools found.";
    return "Latest Toolz tools:\n" + items.map((item, index) =>
      (index + 1) + ". " + item.name + " [" + item.slug + "] " +
      (item.published ? "Published" : "Hidden")
    ).join("\n");
  }

  if (/^TOOL [A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(command)) {
    const slug = command.slice(5).toLowerCase();
    const tool = await env.DB.prepare(
      "SELECT name,slug,description,category,published,updated_at FROM tools WHERE slug=?"
    ).bind(slug).first();
    if (!tool) return "Tool not found: " + slug;
    return "Tool details\n" + tool.name + " [" + tool.slug + "]" +
      "\nCategory: " + tool.category +
      "\nStatus: " + (tool.published ? "Published" : "Hidden") +
      "\nUpdated: " + new Date(Number(tool.updated_at || 0) * 1000).toISOString().slice(0, 10) +
      "\n" + String(tool.description || "").slice(0, 500);
  }

  const actionMatch = command.match(/^(HIDE|SHOW) ([A-Z0-9]+(?:-[A-Z0-9]+)*)$/);
  if (actionMatch) {
    return await requestWhatsAppToolAction(
      env, sender, actionMatch[2].toLowerCase(), actionMatch[1].toLowerCase()
    );
  }

  const confirmMatch = command.match(/^CONFIRM ([A-F0-9]{8})$/);
  if (confirmMatch) {
    return await confirmWhatsAppToolAction(env, sender, admin, confirmMatch[1]);
  }

  if (command === "FEEDBACK") {
    const rows = await env.DB.prepare(
      "SELECT id,tool_name,rating,created_at FROM feedback WHERE status='new' ORDER BY created_at DESC LIMIT 5"
    ).all();
    const items = rows.results || [];
    if (!items.length) return "There is no new feedback.";
    return "Latest new feedback:\n" + items.map(item =>
      "#" + item.id + " | " + String(item.tool_name || "Tool").slice(0, 55) +
      " | " + item.rating + "/5"
    ).join("\n");
  }

  return "Unknown command. Send HELP to see available commands.";
}

async function handleWhatsAppWebhook(request, env, url) {
  if (request.method === "GET") {
    const mode = url.searchParams.get("hub.mode") || "";
    const verifyToken = url.searchParams.get("hub.verify_token") || "";
    const challenge = url.searchParams.get("hub.challenge") || "";
    if (
      mode === "subscribe" &&
      env.WHATSAPP_VERIFY_TOKEN &&
      whatsappConstantTimeEqual(verifyToken, env.WHATSAPP_VERIFY_TOKEN) &&
      challenge.length <= 200
    ) {
      return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
    }
    return new Response("Webhook verification failed.", { status: 403 });
  }

  if (request.method !== "POST") {
    return new Response("Method not allowed.", { status: 405 });
  }

  if (!env.WHATSAPP_APP_SECRET || !env.WHATSAPP_ALLOWED_WA_ID || !env.WHATSAPP_WABA_ID || !env.WHATSAPP_ADMIN_USERNAME) {
    return new Response("Webhook is not configured.", { status: 503 });
  }

  const rawBody = await request.text();
  if (enc.encode(rawBody).length > 256000) {
    return new Response("Payload too large.", { status: 413 });
  }
  const signature = request.headers.get("X-Hub-Signature-256") || "";
  if (!await verifyWhatsAppSignature(rawBody, signature, env.WHATSAPP_APP_SECRET)) {
    return new Response("Invalid signature.", { status: 401 });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid JSON.", { status: 400 });
  }

  if (payload?.object !== "whatsapp_business_account") {
    return new Response("EVENT_RECEIVED", { status: 200 });
  }

  const adminUsername = String(env.WHATSAPP_ADMIN_USERNAME || "").trim();
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(adminUsername)) {
    return new Response("Webhook admin is not configured.", { status: 503 });
  }
  const admin = await env.DB.prepare(
    "SELECT id,username,role FROM admins WHERE username=?"
  ).bind(adminUsername).first();
  if (!admin || admin.role !== "owner") {
    return new Response("Configured WhatsApp account must map to an owner.", { status: 403 });
  }

  await env.DB.prepare(
    "DELETE FROM whatsapp_webhook_events WHERE received_at<?"
  ).bind(now() - 2592000).run();

  for (const entry of (payload.entry || [])) {
    if (String(entry.id || "") !== String(env.WHATSAPP_WABA_ID)) continue;
    for (const change of (entry.changes || [])) {
      const value = change.value || {};
      for (const message of (value.messages || [])) {
        const sender = String(message.from || "");
        const messageId = String(message.id || "");
        const body = message.type === "text" ? String(message.text?.body || "").trim() : "";
        const selection = message.type === "interactive"
          ? String(message.interactive?.list_reply?.id || message.interactive?.button_reply?.id || "")
          : "";
        if (sender !== env.WHATSAPP_ALLOWED_WA_ID || !/^\\d{8,20}$/.test(sender) ||
            !/^wamid\\./.test(messageId) || (!body && !selection) ||
            body.length > 4000 || selection.length > 256) continue;
        const command = selection ? "MENU:" + selection : "MENU:HOME";

        const recent = await env.DB.prepare(
          "SELECT COUNT(*) AS total FROM whatsapp_webhook_events WHERE sender_wa_id=? AND received_at>?"
        ).bind(sender, now() - 60).first();
        if (Number(recent?.total || 0) >= 10) continue;

        const inserted = await env.DB.prepare(
          "INSERT OR IGNORE INTO whatsapp_webhook_events (message_id,sender_wa_id,command,received_at) VALUES (?,?,?,?)"
        ).bind(messageId, sender, command, now()).run();
        if (!inserted.meta?.changes) continue;

        try {
          if (selection) await whatsappMenuSelection(env, sender, admin, selection); else { const handled=await processWhatsAppCmsText(env,sender,admin,body); if(!handled) await whatsappHomeMenu(env,sender,admin); }
        } catch (error) {
          console.error("WHATSAPP_COMMAND_ERROR:", error?.message || error);
        }
      }
    }
  }

  return new Response("EVENT_RECEIVED", { status: 200 });
}

// ============================================================
// MAIN REQUEST HANDLER
// ============================================================

async function handle(request, env) {
  if (!env.DB) {
    return fail("D1 binding DB is missing.", 503);
  }

  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  const origin = request.headers.get("Origin");

  if (origin && origin !== ORIGIN) {
    return fail("Invalid origin.", 403);
  }

  // WHATSAPP CLOUD API WEBHOOK
  if (path === "/api/whatsapp/webhook") {
    return await handleWhatsAppWebhook(request, env, url);
  }

  // PUBLIC MAINTENANCE STATUS API

  if (path === "/api/maintenance/status" && method === "GET") {
    const requestedPath = url.searchParams.get("path") || "/";
    const normalizedPath = normalizePagePath(requestedPath);

    if (!normalizedPath) {
      return fail("Invalid page path.");
    }

    return json(await getMaintenanceRule(env, normalizedPath));
  }

  // SETUP STATUS

  if (path === "/api/setup-status" && method === "GET") {
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM admins"
    ).first();

    return json({
      initialized: Number(row?.total || 0) > 0
    });
  }

  // PUBLIC TOOL LIST

  if (path === "/api/tools" && method === "GET") {
    const rows = await env.DB.prepare(
      "SELECT slug,name,description,category,icon FROM tools WHERE published=1 ORDER BY created_at DESC"
    ).all();

    return json({ tools: rows.results || [] });
  }


  // Public reply lookup for the anonymous visitor browser.
  if (path === "/api/feedback/replies" && method === "GET") {
    const visitorId = url.searchParams.get("visitorId") || "";
    if (!/^[a-f0-9-]{16,80}$/i.test(visitorId)) return fail("Invalid feedback session.", 400);
    const visitorHash = await hash(visitorId);
    const rows = await env.DB.prepare("SELECT id,tool_slug,tool_name,rating,reply,replied_at FROM feedback WHERE visitor_hash=? AND length(reply)>0 ORDER BY replied_at DESC LIMIT 30").bind(visitorHash).all();
    return json({ replies: rows.results || [] });
  }


  // Browser push subscription management. The visitor ID is never exposed in notification URLs.
  if (path === "/api/feedback/push/subscribe" && method === "POST") {
    let body;
    try { body = await readBody(request, 12000); } catch (e) { return fail(e.message); }
    const visitorId = typeof body?.visitorId === "string" ? body.visitorId : "";
    const subscription = body?.subscription;
    if (!/^[a-f0-9-]{16,80}$/i.test(visitorId)) return fail("Invalid feedback session.");
    if (!subscription || typeof subscription.endpoint !== "string" || typeof subscription.keys?.p256dh !== "string" || typeof subscription.keys?.auth !== "string") return fail("Invalid push subscription.");
    let endpoint;
    try { endpoint = new URL(subscription.endpoint); } catch { return fail("Invalid push endpoint."); }
    const host = endpoint.hostname.toLowerCase();
    const allowed = host === "fcm.googleapis.com" || host.endsWith(".push.services.mozilla.com") || host.endsWith(".notify.windows.com") || host === "web.push.apple.com" || host.endsWith(".push.apple.com");
    if (endpoint.protocol !== "https:" || !allowed || endpoint.username || endpoint.password || endpoint.href.length > 3000) return fail("Unsupported push service endpoint.");
    if (subscription.keys.p256dh.length > 200 || subscription.keys.auth.length > 100) return fail("Invalid push keys.");
    const visitorHash = await hash(visitorId);
    await env.DB.prepare("INSERT INTO feedback_push_subscriptions (visitor_hash,endpoint,p256dh,auth,created_at,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET visitor_hash=excluded.visitor_hash,p256dh=excluded.p256dh,auth=excluded.auth,updated_at=excluded.updated_at").bind(visitorHash, endpoint.href, subscription.keys.p256dh, subscription.keys.auth, now(), now()).run();
    return json({ ok: true });
  }
  if (path === "/api/feedback/push/unsubscribe" && method === "POST") {
    let body;
    try { body = await readBody(request, 5000); } catch (e) { return fail(e.message); }
    const visitorId = typeof body?.visitorId === "string" ? body.visitorId : "";
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
    if (!/^[a-f0-9-]{16,80}$/i.test(visitorId) || !endpoint) return fail("Invalid subscription.");
    await env.DB.prepare("DELETE FROM feedback_push_subscriptions WHERE visitor_hash=? AND endpoint=?").bind(await hash(visitorId), endpoint).run();
    return json({ ok: true });
  }

  // PUBLIC TOOL FEEDBACK
  if (path === "/api/feedback" && method === "POST") {
    let body;
    try { body = await readBody(request, 6000); }
    catch (e) { return fail(e.message, 413); }
    const toolSlug = typeof body?.toolSlug === "string" ? body.toolSlug.trim() : "";
    const toolName = typeof body?.toolName === "string" ? body.toolName.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 90) : "";
    const comment = typeof body?.comment === "string" ? body.comment.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 300) : "";
    const rating = Number(body?.rating);
    const visitorId = typeof body?.visitorId === "string" ? body.visitorId : "";
    if (!validSlug(toolSlug) || !toolName) return fail("Invalid tool information.");
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Choose a star rating from 1 to 5.");
    if (!/^[a-f0-9-]{16,80}$/i.test(visitorId)) return fail("Feedback session is invalid. Refresh the page and try again.");
    const visitorHash = await hash(visitorId);
    const recent = await env.DB.prepare("SELECT COUNT(*) AS total FROM feedback WHERE visitor_hash=? AND created_at>?").bind(visitorHash, now()-86400).first();
    if (Number(recent?.total || 0) >= 8) return fail("You've reached the daily feedback limit. Please try again later.", 429);
    const duplicate = await env.DB.prepare("SELECT id FROM feedback WHERE tool_slug=? AND visitor_hash=? AND created_at>? LIMIT 1").bind(toolSlug, visitorHash, now()-86400).first();
    if (duplicate) return fail("You've already rated this tool recently. Thank you!", 409);
    await env.DB.prepare("INSERT INTO feedback (tool_slug,tool_name,rating,comment,visitor_hash,status,created_at) VALUES (?,?,?,?,?,'new',?)").bind(toolSlug,toolName,rating,comment,visitorHash,now()).run();
    return json({ok:true,message:"Thanks for helping improve Toolz!"},201);
  }

  // ============================================================
  // ADMIN API
  // ============================================================

  if (path.startsWith("/api/admin/")) {
    const parts = path.replace(/^\/api\/admin\/?/, "")
      .split("/")
      .filter(Boolean);

    const action = parts[0] || "";

    // FIRST OWNER SETUP

    if (action === "setup" && method === "POST") {
      const count = await env.DB.prepare(
        "SELECT COUNT(*) AS total FROM admins"
      ).first();

      if (Number(count?.total || 0) > 0) {
        return fail("Setup already completed.", 409);
      }

      if (!env.ADMIN_SETUP_KEY || env.ADMIN_SETUP_KEY.length < 32) {
        return fail("Setup secret is missing.", 503);
      }

      let body;

      try {
        body = await readBody(request, 12000);
      } catch (e) {
        return fail(e.message);
      }

      if (
        typeof body.setupKey !== "string" ||
        await hash(body.setupKey) !== await hash(env.ADMIN_SETUP_KEY)
      ) {
        return fail("Invalid setup key.", 403);
      }

      if (!validUsername(body.username) || !validPassword(body.password)) {
        return fail(
          "Username must be 3-32 characters and password 12-128 characters."
        );
      }

      try {
        await createAdmin(env, body.username, body.password, "owner");

        console.log("OWNER_SETUP_SUCCESS");

        return json({ ok: true }, 201);
      } catch (error) {
        console.error(
          "OWNER_SETUP_INSERT_ERROR:",
          error?.message || String(error)
        );

        return fail("Could not create owner account.", 409);
      }
    }

    // ADMIN LOGIN

    if (action === "login" && method === "POST") {
      let body;

      try {
        body = await readBody(request, 12000);
      } catch (e) {
        return fail(e.message);
      }

      if (
        typeof body.username !== "string" ||
        typeof body.password !== "string"
      ) {
        return fail("Enter username and password.");
      }

      const user = await env.DB.prepare(
        "SELECT * FROM admins WHERE username=?"
      ).bind(body.username).first();

      if (
        !user ||
        await passwordHash(body.password, user.password_salt) !== user.password_hash
      ) {
        return fail("Incorrect username or password.", 401);
      }

      const session = token();

      await env.DB.prepare(
        "INSERT INTO admin_sessions (token_hash,admin_id,expires_at,created_at) VALUES (?,?,?,?)"
      ).bind(await hash(session), user.id, now() + 604800, now()).run();

      return json(
        {
          ok: true,
          token: session,
          admin: {
            id: user.id,
            username: user.username,
            role: user.role
          }
        },
        200,
        { "Set-Cookie": setCookie(session) }
      );
    }

    // LOGOUT

    if (action === "logout" && method === "POST") {
      const session = getSessionToken(request);

      if (session) {
        await env.DB.prepare(
          "DELETE FROM admin_sessions WHERE token_hash=?"
        ).bind(await hash(session)).run();
      }

      return json(
        { ok: true },
        200,
        { "Set-Cookie": clearCookie }
      );
    }

    const admin = await getAdmin(request, env);

    // CURRENT ADMIN

    if (action === "me" && method === "GET") {
      if (!admin) {
        return fail("Authentication required.", 401);
      }

      const stats = await env.DB.prepare(
        "SELECT COUNT(*) AS total, SUM(CASE WHEN published=1 THEN 1 ELSE 0 END) AS published FROM tools"
      ).first();

      const admins = admin.role === "owner"
        ? await env.DB.prepare("SELECT COUNT(*) AS total FROM admins").first()
        : null;
      const feedbackStats = await env.DB.prepare("SELECT COUNT(*) AS total FROM feedback").first();

      return json({
        admin,
        stats: {
          total: stats?.total || 0,
          published: stats?.published || 0,
          admins: admins?.total ?? null,
          feedback: Number(feedbackStats?.total || 0)
        }
      });
    }

    if (!admin) {
      return fail("Authentication required.", 401);
    }


    // FEEDBACK MANAGER: ADMIN + OWNER
    if (action === "feedback") {
      if (!["admin", "owner"].includes(admin.role)) return fail("Administrator access required.", 403);
      if (method === "GET" && !parts[1]) {
        const status = url.searchParams.get("status") || "all";
        const search = (url.searchParams.get("search") || "").trim().slice(0, 100);
        const conditions = [], values = [];
        if (["new", "reviewed", "archived"].includes(status)) { conditions.push("status=?"); values.push(status); }
        if (search) { conditions.push("(tool_name LIKE ? OR tool_slug LIKE ? OR comment LIKE ?)"); values.push("%"+search+"%","%"+search+"%","%"+search+"%"); }
        const where = conditions.length ? " WHERE " + conditions.join(" AND ") : "";
        const rows = await env.DB.prepare("SELECT id,tool_slug,tool_name,rating,comment,reply,replied_at,status,created_at FROM feedback"+where+" ORDER BY created_at DESC LIMIT 100").bind(...values).all();
        const stats = await env.DB.prepare("SELECT COUNT(*) AS total,ROUND(AVG(rating),2) AS average,SUM(CASE WHEN status='new' THEN 1 ELSE 0 END) AS new_count FROM feedback").first();
        return json({feedback:rows.results||[],stats:{total:Number(stats?.total||0),average:Number(stats?.average||0),new:Number(stats?.new_count||0)}});
      }
      if (parts[1] && parts[2] === "reply" && method === "POST") {
        const id = Number(parts[1]);
        if (!Number.isSafeInteger(id) || id < 1) return fail("Invalid feedback ID.");
        let body;
        try { body = await readBody(request, 5000); } catch (e) { return fail(e.message); }
        const reply = typeof body?.reply === "string" ? body.reply.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, " ").trim().slice(0, 1000) : "";
        if (!reply) return fail("Write a reply before sending.");
        const target = await env.DB.prepare("SELECT visitor_hash,tool_slug FROM feedback WHERE id=?").bind(id).first();
        if (!target) return fail("Feedback not found.", 404);
        const repliedAt = now();
        const result = await env.DB.prepare("UPDATE feedback SET reply=?,replied_at=? WHERE id=?").bind(reply, repliedAt, id).run();
        if (!result.meta?.changes) return fail("Feedback not found.", 404);
        const notificationsSent = await notifyFeedbackVisitor(env, target, reply);
        return json({ ok: true, replied_at: repliedAt, notificationsSent });
      }
      if (parts[1] && parts[2] === "status" && method === "POST") {
        const id=Number(parts[1]); if(!Number.isSafeInteger(id)||id<1)return fail("Invalid feedback ID.");
        let body; try{body=await readBody(request,4000);}catch(e){return fail(e.message);}
        if(!["new","reviewed","archived"].includes(body?.status))return fail("Invalid feedback status.");
        const result=await env.DB.prepare("UPDATE feedback SET status=? WHERE id=?").bind(body.status,id).run();
        if(!result.meta?.changes)return fail("Feedback not found.",404);
        return json({ok:true,status:body.status});
      }
      if (parts[1] && method === "DELETE") {
        const id=Number(parts[1]); if(!Number.isSafeInteger(id)||id<1)return fail("Invalid feedback ID.");
        const result=await env.DB.prepare("DELETE FROM feedback WHERE id=?").bind(id).run();
        if(!result.meta?.changes)return fail("Feedback not found.",404);
        return json({ok:true});
      }
    }

    // URL SHORTENER MANAGEMENT: ADMIN + OWNER
    if(action==="links"){
      if(!["admin","owner"].includes(admin.role))return fail("Administrator access required.",403);
      if(!env.LINK_DB)return fail("URL database binding LINK_DB is missing.",503);
      if(method==="GET"&&!parts[1]){
        const search=(url.searchParams.get("search")||"").trim().slice(0,200),status=url.searchParams.get("status")||"all",conditions=[],values=[];
        if(status==="active")conditions.push("is_active=1");if(status==="revoked")conditions.push("is_active=0");
        if(search){conditions.push("(slug LIKE ? OR destination_url LIKE ?)");values.push("%"+search+"%","%"+search+"%");}
        const where=conditions.length?" WHERE "+conditions.join(" AND "):"";
        const rows=await env.LINK_DB.prepare("SELECT slug,destination_url,created_at,click_count,is_active,expires_at,CASE WHEN password_hash IS NULL THEN 0 ELSE 1 END AS is_protected FROM links"+where+" ORDER BY created_at DESC LIMIT 250").bind(...values).all();
        const stats=await env.LINK_DB.prepare("SELECT COUNT(*) AS total,SUM(CASE WHEN is_active=1 THEN 1 ELSE 0 END) AS active,SUM(click_count) AS clicks FROM links").first();
        return json({links:rows.results||[],stats:{total:Number(stats?.total||0),active:Number(stats?.active||0),clicks:Number(stats?.clicks||0)}});
      }
      if(method==="POST"&&!parts[1]){
        let b;try{b=await readBody(request,12000);}catch(e){return fail(e.message);}
        let rawUrl=typeof b.url==="string"?b.url.trim():"";if(rawUrl&&!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(rawUrl))rawUrl="https://"+rawUrl;
        const destination=safeLinkDestination(rawUrl);if(!destination||destination.length>8192)return fail("Enter a valid HTTP or HTTPS destination URL.");
        const alias=b.alias?String(b.alias).trim():"";if(alias&&!/^[A-Za-z0-9_-]{3,30}$/.test(alias))return fail("Custom alias must be 3-30 letters, numbers, underscores or hyphens.");
        const password=b.password?String(b.password):null;if(password!==null&&(password.length<8||password.length>128))return fail("Password must be 8-128 characters.");
        let expiresAt=null;if(b.expiresInDays!==null&&b.expiresInDays!==undefined&&b.expiresInDays!=="lifetime"){const days=Number(b.expiresInDays);if(!Number.isInteger(days)||days<1||days>30)return fail("Expiry must be lifetime or 1-30 days.");expiresAt=now()+days*86400;}
        const slug=alias||randomLinkCode(),salt=password?linkB64Url(crypto.getRandomValues(new Uint8Array(16))):null,passwordHashValue=password?await linkPasswordHash(password,salt):null,id=linkB64Url(crypto.getRandomValues(new Uint8Array(16)));
        try{await env.LINK_DB.prepare("INSERT INTO links (id,slug,destination_url,password_salt,password_hash,created_at,expires_at) VALUES (?,?,?,?,?,?,?)").bind(id,slug,destination,salt,passwordHashValue,now(),expiresAt).run();}
        catch(e){if(String(e).includes("UNIQUE"))return fail("This short code is already taken.",409);console.error("ADMIN_LINK_CREATE_ERROR",e);return fail("Could not create short link.",500);}
        return json({ok:true,slug,shortUrl:"https://toolz-link-api.lakninduk.workers.dev/s/"+encodeURIComponent(slug),expiresAt},201);
      }
      if(parts[1]&&parts[2]==="status"&&method==="POST"){
        let b;try{b=await readBody(request,4000);}catch(e){return fail(e.message);}if(typeof b?.active!=="boolean")return fail("Choose whether this short link should be active.");
        const result=await env.LINK_DB.prepare("UPDATE links SET is_active=? WHERE slug=?").bind(b.active?1:0,parts[1]).run();if(!result.meta?.changes)return fail("Short link not found.",404);return json({ok:true,active:b.active});
      }
      if(parts[1]&&parts[2]==="settings"&&method==="PUT"){
        const slug=parts[1];let b;try{b=await readBody(request,12000);}catch(e){return fail(e.message);}
        const expiresAt=b?.expiresAt===null?null:Number(b?.expiresAt);if(expiresAt!==null&&(!Number.isSafeInteger(expiresAt)||expiresAt<=now()))return fail("Expiry must be a future date, or choose Lifetime.");
        const pa=b?.passwordAction||"keep";if(!["keep","remove","set"].includes(pa))return fail("Invalid password setting.");
        let salt=null,ph=null;if(pa==="set"){if(typeof b.password!=="string"||b.password.length<8||b.password.length>128)return fail("Link password must be 8-128 characters.");salt=linkB64Url(crypto.getRandomValues(new Uint8Array(16)));ph=await linkPasswordHash(b.password,salt);}
        const exists=await env.LINK_DB.prepare("SELECT slug FROM links WHERE slug=?").bind(slug).first();if(!exists)return fail("Short link not found.",404);
        if(pa==="keep")await env.LINK_DB.prepare("UPDATE links SET expires_at=? WHERE slug=?").bind(expiresAt,slug).run();
        else if(pa==="remove")await env.LINK_DB.prepare("UPDATE links SET expires_at=?,password_salt=NULL,password_hash=NULL WHERE slug=?").bind(expiresAt,slug).run();
        else await env.LINK_DB.prepare("UPDATE links SET expires_at=?,password_salt=?,password_hash=? WHERE slug=?").bind(expiresAt,salt,ph,slug).run();
        return json({ok:true,expiresAt});
      }
      if(parts[1]&&method==="PUT"&&!parts[2]){
        let b;try{b=await readBody(request,12000);}catch(e){return fail(e.message);}const dest=safeLinkDestination(String(b?.destinationUrl||"").trim());
        if(!dest||dest.length>8192)return fail("Enter a valid HTTP or HTTPS URL.");
        const result=await env.LINK_DB.prepare("UPDATE links SET destination_url=? WHERE slug=?").bind(dest,parts[1]).run();if(!result.meta?.changes)return fail("Short link not found or destination unchanged.",404);
        return json({ok:true,slug:parts[1],destination_url:dest});
      }
      if(parts[1]&&method==="DELETE"&&!parts[2]){
        const result=await env.LINK_DB.prepare("DELETE FROM links WHERE slug=?").bind(parts[1]).run();if(!result.meta?.changes)return fail("Short link not found.",404);
        await env.LINK_DB.prepare("DELETE FROM unlock_attempts WHERE slug=?").bind(parts[1]).run();return json({ok:true});
      }
    }

    // MAINTENANCE MANAGEMENT - OWNER ONLY

    if (action === "maintenance" && method === "GET") {
      if (admin.role !== "owner") {
        return fail("Owner access required.", 403);
      }

      const site = await env.DB.prepare(
        "SELECT id,screen_type,enabled FROM maintenance_rules WHERE scope='site' LIMIT 1"
      ).first();

      const pages = await env.DB.prepare(
        "SELECT id,page_path,screen_type,enabled FROM maintenance_rules WHERE scope='page' ORDER BY page_path"
      ).all();

      return json({
        site: site || {
          enabled: 0,
          screen_type: "maintenance"
        },
        pages: pages.results || []
      });
    }

    // UPDATE FULL-SITE MAINTENANCE

    if (action === "maintenance" && parts[1] === "site" && method === "PUT") {
      if (admin.role !== "owner") {
        return fail("Owner access required.", 403);
      }

      let b;

      try {
        b = await readBody(request, 4000);
      } catch (e) {
        return fail(e.message);
      }

      const enabled = b.enabled ? 1 : 0;
      const screenType = b.screenType === "deactivated"
        ? "deactivated"
        : "maintenance";

      await env.DB.prepare(
        "INSERT INTO maintenance_rules (scope,page_path,screen_type,enabled,created_by,created_at,updated_at) VALUES ('site',NULL,?,?,?, ?,?) ON CONFLICT(scope) WHERE scope='site' DO UPDATE SET screen_type=excluded.screen_type,enabled=excluded.enabled,updated_at=excluded.updated_at"
      ).bind(
        screenType,
        enabled,
        admin.id,
        now(),
        now()
      ).run();

      return json({ ok: true });
    }

    // ADD OR UPDATE PAGE MAINTENANCE

    if (action === "maintenance" && parts[1] === "pages" && method === "POST") {
      if (admin.role !== "owner") {
        return fail("Owner access required.", 403);
      }

      let b;

      try {
        b = await readBody(request, 4000);
      } catch (e) {
        return fail(e.message);
      }

      const pagePath = normalizePagePath(b.pagePath);

      if (!pagePath) {
        return fail("Invalid public page path.");
      }

      const screenType = b.screenType === "deactivated"
        ? "deactivated"
        : "maintenance";

      await env.DB.prepare(
        "INSERT INTO maintenance_rules (scope,page_path,screen_type,enabled,created_by,created_at,updated_at) VALUES ('page',?,?,?,?,?,?) ON CONFLICT(page_path) WHERE scope='page' DO UPDATE SET screen_type=excluded.screen_type,enabled=1,updated_at=excluded.updated_at"
      ).bind(
        pagePath,
        screenType,
        1,
        admin.id,
        now(),
        now()
      ).run();

      return json({ ok: true });
    }

    // DELETE PAGE MAINTENANCE RULE

    if (
      action === "maintenance" &&
      parts[1] === "pages" &&
      parts[2] &&
      method === "DELETE"
    ) {
      if (admin.role !== "owner") {
        return fail("Owner access required.", 403);
      }

      const id = Number(parts[2]);

      if (!Number.isInteger(id)) {
        return fail("Invalid maintenance rule.");
      }

      await env.DB.prepare(
        "DELETE FROM maintenance_rules WHERE id=? AND scope='page'"
      ).bind(id).run();

      return json({ ok: true });
    }

    // TOOL SOURCE

    if (
      action === "tools" &&
      parts[1] &&
      parts[2] === "source" &&
      method === "GET"
    ) {
      const row = await env.DB.prepare(
        "SELECT html FROM tools WHERE slug=?"
      ).bind(parts[1]).first();

      return row
        ? json({ html: row.html })
        : fail("Tool not found.", 404);
    }

    // LIST TOOLS

    if (action === "tools" && method === "GET") {
      const rows = await env.DB.prepare(
        "SELECT id,slug,name,description,category,icon,published,updated_at FROM tools ORDER BY updated_at DESC"
      ).all();

      return json({ tools: rows.results || [] });
    }

    // CREATE TOOL

    if (action === "tools" && method === "POST") {
      let b;

      try {
        b = await readBody(request, 800000);
      } catch (e) {
        return fail(e.message, 413);
      }

      const name = String(b.name || "").trim().slice(0, 90);
      const description = String(b.description || "").trim().slice(0, 240);
      const category = String(b.category || "Utilities").slice(0, 40);
      const icon = String(b.icon || "🧰").slice(0, 12);
      const slug = slugify(b.slug || name);

      if (
        !name ||
        !description ||
        !validSlug(slug) ||
        typeof b.html !== "string" ||
        !b.html.trim()
      ) {
        return fail("Complete all required fields.");
      }

      if (enc.encode(b.html).length > 750000) {
        return fail("HTML too large.", 413);
      }

      try {
        await env.DB.prepare(
          "INSERT INTO tools (slug,name,description,category,icon,html,published,created_by,updated_at,created_at) VALUES (?,?,?,?,?,?,1,?,?,?)"
        ).bind(
          slug, name, description, category, icon,
          b.html, admin.id, now(), now()
        ).run();

        let publish;

        try {
          publish = await publishToolToGitHub(env, {
            slug, name, description
          });
        } catch (error) {
          console.error("GITHUB_PUBLISH_ERROR:", error?.message || error);
          publish = { error: error?.message || "GitHub publishing failed." };
        }

        return json({ ok: true, slug, publish }, 201);
      } catch (error) {
        console.error("TOOL_CREATE_ERROR:", error?.message || error);
        return fail("Could not create tool. Check Worker logs.", 409);
      }
    }

    // UPDATE TOOL

    if (action === "tools" && parts[1] && method === "PUT") {
      const slug = parts[1];

      if (!validSlug(slug)) {
        return fail("Invalid slug.");
      }

      let b;

      try {
        b = await readBody(request, 800000);
      } catch (e) {
        return fail(e.message, 413);
      }

      const name = String(b.name || "").trim().slice(0, 90);
      const description = String(b.description || "").trim().slice(0, 240);

      if (
        !name ||
        !description ||
        typeof b.html !== "string" ||
        !b.html.trim()
      ) {
        return fail("Complete all required fields.");
      }

      if (enc.encode(b.html).length > 750000) {
        return fail("HTML too large.", 413);
      }

      const result = await env.DB.prepare(
        "UPDATE tools SET name=?,description=?,category=?,icon=?,html=?,updated_at=? WHERE slug=?"
      ).bind(
        name,
        description,
        String(b.category || "Utilities").slice(0, 40),
        String(b.icon || "🧰").slice(0, 12),
        b.html,
        now(),
        slug
      ).run();

      if (!result.meta?.changes) {
        return fail("Tool not found.", 404);
      }

      const current = await env.DB.prepare(
        "SELECT published FROM tools WHERE slug=?"
      ).bind(slug).first();

      let publish = { skipped: true, reason: "Tool is not published." };

      if (current?.published) {
        try {
          publish = await publishToolToGitHub(env, {
            slug, name, description
          });
        } catch (error) {
          console.error("GITHUB_UPDATE_ERROR:", error?.message || error);
          publish = { error: error?.message || "GitHub publishing failed." };
        }
      }

      return json({ ok: true, slug, publish });
    }

    // TOOL VISIBILITY

    if (
      action === "tools" &&
      parts[1] &&
      parts[2] === "visibility" &&
      method === "POST"
    ) {
      const slug = parts[1];

      if (!validSlug(slug)) {
        return fail("Invalid slug.");
      }

      let b;

      try {
        b = await readBody(request, 4000);
      } catch (e) {
        return fail(e.message);
      }

      const published = b.published ? 1 : 0;

      const result = await env.DB.prepare(
        "UPDATE tools SET published=?,updated_at=? WHERE slug=?"
      ).bind(published, now(), slug).run();

      if (!result.meta?.changes) {
        return fail("Tool not found.", 404);
      }

      let publish;

      try {
        if (published) {
          const tool = await env.DB.prepare(
            "SELECT slug,name,description FROM tools WHERE slug=?"
          ).bind(slug).first();

          publish = await publishToolToGitHub(env, tool);
        } else {
          await removeToolFromGitHub(env, slug, false);
          publish = { sitemap: false, removed: true };
        }
      } catch (error) {
        console.error("GITHUB_VISIBILITY_ERROR:", error?.message || error);
        publish = { error: error?.message || "GitHub sync failed." };
      }

      return json({ ok: true, published: !!published, publish });
    }

    // DELETE TOOL

    if (action === "tools" && parts[1] && method === "DELETE") {
      const slug = parts[1];

      if (!validSlug(slug)) {
        return fail("Invalid slug.");
      }

      const result = await env.DB.prepare(
        "DELETE FROM tools WHERE slug=?"
      ).bind(slug).run();

      if (!result.meta?.changes) {
        return fail("Tool not found.", 404);
      }

      let publish;

      try {
        await removeToolFromGitHub(env, slug, true);
        publish = { sitemap: false, wrapperRemoved: true };
      } catch (error) {
        console.error("GITHUB_DELETE_SYNC_ERROR:", error?.message || error);
        publish = { error: error?.message || "GitHub cleanup failed." };
      }

      return json({ ok: true, publish });
    }

    // ADMIN MANAGEMENT

    if (action === "admins" && admin.role === "owner") {
      if (method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT id,username,role,created_at FROM admins ORDER BY created_at"
        ).all();

        return json({ admins: rows.results || [] });
      }

      if (method === "POST") {
        let b;

        try {
          b = await readBody(request, 12000);
        } catch (e) {
          return fail(e.message);
        }

        if (!validUsername(b.username) || !validPassword(b.password)) {
          return fail("Invalid username or password.");
        }

        try {
          await createAdmin(
            env,
            b.username,
            b.password,
            b.role === "owner" ? "owner" : "admin",
            admin.id
          );

          return json({ ok: true }, 201);
        } catch (error) {
          console.error("ADMIN_CREATE_ERROR:", error?.message || error);
          return fail("Could not create admin account.", 409);
        }
      }

      if (method === "DELETE" && parts[1]) {
        const id = Number(parts[1]);

        if (!Number.isInteger(id) || id === admin.id) {
          return fail("Cannot remove your own account.");
        }

        const target = await env.DB.prepare(
          "SELECT id,role FROM admins WHERE id=?"
        ).bind(id).first();

        if (!target) {
          return fail("Admin not found.", 404);
        }

        const owners = await env.DB.prepare(
          "SELECT COUNT(*) AS total FROM admins WHERE role='owner'"
        ).first();

        if (target.role === "owner" && Number(owners.total) <= 1) {
          return fail("At least one owner must remain.", 409);
        }

        await env.DB.prepare(
          "DELETE FROM admin_sessions WHERE admin_id=?"
        ).bind(id).run();

        await env.DB.prepare(
          "DELETE FROM admins WHERE id=?"
        ).bind(id).run();

        return json({ ok: true });
      }
    }

    return fail("Endpoint not found.", 404);
  }

  // ============================================================
  // PUBLIC TOOL VIEW
  // ============================================================

  if (path.startsWith("/tools/") && method === "GET") {
    const slug = path.split("/")[2] || "";

    if (!validSlug(slug)) {
      return new Response("Tool not found.", {
        status: 404,
        headers: cors
      });
    }

    const tool = await env.DB.prepare(
      "SELECT name,html FROM tools WHERE slug=? AND published=1"
    ).bind(slug).first();

    if (!tool) {
      return new Response("Tool not found.", {
        status: 404,
        headers: cors
      });
    }

    const bytes = enc.encode(tool.html);
    let binary = "";

    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(
        ...bytes.subarray(i, i + 0x8000)
      );
    }

    const encoded = btoa(binary);
    const title = htmlEscape(tool.name);

    const page =
      '<!doctype html><html><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + title + ' | Toolz</title>' +
      '<style>html,body{margin:0;background:#08080d;color:white;font-family:Inter,system-ui,sans-serif}.bar{height:58px;display:flex;align-items:center;padding:0 18px;background:#101017}.brand{font-weight:900}.brand b{color:#f59e0b}.back{margin-left:auto;color:#fbbf24}iframe{width:100%;height:calc(100vh - 58px);border:0;background:white}</style>' +
      '</head><body><header class="bar">' +
      '<div class="brand">T toolz<b>.run.place</b></div>' +
      '<a class="back" href="https://toolz.run.place/">← All tools</a>' +
      '</header><iframe id="tool-frame" sandbox="allow-scripts allow-forms allow-downloads"></iframe>' +
      '<script>const binary=atob("' + encoded +
      '");const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));document.getElementById("tool-frame").srcdoc=new TextDecoder().decode(bytes);</script>' +
      '</body></html>';

    return new Response(page, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  }

  return fail("Not found.", 404);
}

// ============================================================
// WORKER ENTRY POINT
// ============================================================

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      console.error("WORKER_ERROR:", error?.message || error);
      return fail("Server error. Check Worker logs.", 500);
    }
  }
};

