// Add these routes inside handle(request, env) in the Toolz Admin Worker.
// Required D1 schema is in admin/schema.sql. These routes are designed to be
// inserted after the existing public /api/tools route and before /api/admin handling.
//
// Public status endpoint:
// GET /api/maintenance/status?path=/some/page
if (path === "/api/maintenance/status" && method === "GET") {
  const requestedPath = url.searchParams.get("path") || "/";
  const normalizedPath = requestedPath === "/" ? "/" : "/" + requestedPath.split("/").filter(Boolean).join("/") + "/";
  const siteRule = await env.DB.prepare(
    "SELECT screen_type FROM maintenance_rules WHERE scope='site' AND enabled=1 LIMIT 1"
  ).first();
  if (siteRule) return json({ active: true, scope: "site", screenType: siteRule.screen_type });
  const pageRule = await env.DB.prepare(
    "SELECT screen_type FROM maintenance_rules WHERE scope='page' AND enabled=1 AND page_path=? LIMIT 1"
  ).bind(normalizedPath).first();
  return json(pageRule
    ? { active: true, scope: "page", screenType: pageRule.screen_type }
    : { active: false });
}

// Admin routes: add inside the existing if (path.startsWith("/api/admin/")) block,
// after const admin = await getAdmin(request, env); and after the !admin guard.
// Maintenance is owner-only because it can disable public access.
if (action === "maintenance") {
  if (admin.role !== "owner") return fail("Owner access required.", 403);
  if (method === "GET") {
    const site = await env.DB.prepare(
      "SELECT id,screen_type,enabled FROM maintenance_rules WHERE scope='site' LIMIT 1"
    ).first();
    const pages = await env.DB.prepare(
      "SELECT id,page_path,screen_type,enabled FROM maintenance_rules WHERE scope='page' ORDER BY page_path"
    ).all();
    return json({ site: site || { enabled: 0, screen_type: "maintenance" }, pages: pages.results || [] });
  }
}
if (action === "maintenance" && parts[1] === "site" && method === "PUT") {
  if (!admin || admin.role !== "owner") return fail("Owner access required.", 403);
  let b; try { b = await readBody(request, 4000); } catch (e) { return fail(e.message); }
  const enabled = b.enabled ? 1 : 0;
  const screenType = b.screenType === "deactivated" ? "deactivated" : "maintenance";
  await env.DB.prepare(
    "INSERT INTO maintenance_rules (scope,page_path,screen_type,enabled,created_by,created_at,updated_at) VALUES ('site',NULL,?,?,?, ?,?) ON CONFLICT(scope) WHERE scope='site' DO UPDATE SET screen_type=excluded.screen_type,enabled=excluded.enabled,updated_at=excluded.updated_at"
  ).bind(screenType, enabled, admin.id, now(), now()).run();
  return json({ ok: true });
}
if (action === "maintenance" && parts[1] === "pages" && method === "POST") {
  if (!admin || admin.role !== "owner") return fail("Owner access required.", 403);
  let b; try { b = await readBody(request, 4000); } catch (e) { return fail(e.message); }
  if (typeof b.pagePath !== "string" || !b.pagePath.startsWith("/") || b.pagePath.includes("?") || b.pagePath.includes("#") || b.pagePath.startsWith("/admin") || b.pagePath.startsWith("/api/")) return fail("Invalid public page path.");
  const pagePath = b.pagePath === "/" ? "/" : "/" + b.pagePath.split("/").filter(Boolean).join("/") + "/";
  const screenType = b.screenType === "deactivated" ? "deactivated" : "maintenance";
  await env.DB.prepare(
    "INSERT INTO maintenance_rules (scope,page_path,screen_type,enabled,created_by,created_at,updated_at) VALUES ('page',?,?,?,?,?,?) ON CONFLICT(page_path) WHERE scope='page' DO UPDATE SET screen_type=excluded.screen_type,enabled=1,updated_at=excluded.updated_at"
  ).bind(pagePath, screenType, 1, admin.id, now(), now()).run();
  return json({ ok: true });
}
if (action === "maintenance" && parts[1] === "pages" && parts[2] && method === "DELETE") {
  if (!admin || admin.role !== "owner") return fail("Owner access required.", 403);
  const id = Number(parts[2]);
  if (!Number.isInteger(id)) return fail("Invalid maintenance rule.");
  await env.DB.prepare("DELETE FROM maintenance_rules WHERE id=? AND scope='page'").bind(id).run();
  return json({ ok: true });
}


// Direct Worker-hosted tool pages: insert this block immediately before
// the existing "// PUBLIC TOOL VIEW" section in handle(). This also protects
// the iframe URL from being opened directly while maintenance is active.
if (path.startsWith("/tools/") && method === "GET") {
  const slug = path.split("/")[2] || "";
  const toolPagePath = "/tools/" + slug + "/";
  const siteRule = await env.DB.prepare(
    "SELECT screen_type FROM maintenance_rules WHERE scope='site' AND enabled=1 LIMIT 1"
  ).first();
  const pageRule = siteRule ? null : await env.DB.prepare(
    "SELECT screen_type FROM maintenance_rules WHERE scope='page' AND enabled=1 AND page_path=? LIMIT 1"
  ).bind(toolPagePath).first();
  const activeRule = siteRule || pageRule;
  if (activeRule) {
    const deactivated = activeRule.screen_type === "deactivated";
    const title = deactivated ? "Temporarily Deactivated" : "Under Maintenance";
    const message = deactivated ? "This page is temporarily unavailable." : "We’re improving Toolz. Please try again later.";
    const page = "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><meta name='robots' content='noindex,nofollow'><title>" + title + " | Toolz</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:22px;background:#171719;color:#f5f2f1;font-family:Inter,system-ui,sans-serif}.card{max-width:520px;padding:42px;text-align:center;border:1px solid #3b393c;border-radius:22px;background:#222225}h1{font-size:34px}p{color:#b9b1b0;line-height:1.7}</style></head><body><main class='card'><h1>" + title + "</h1><p>" + message + "</p></main></body></html>";
    return new Response(page, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "3600", "X-Robots-Tag": "noindex, nofollow" } });
  }
}
