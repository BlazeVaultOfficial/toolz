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
