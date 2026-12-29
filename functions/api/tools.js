import { json, fail } from "../_lib/admin.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return fail("Method not allowed.", 405);
  if (!env.DB) return json({ tools: [] });
  const rows = await env.DB.prepare(
    "SELECT slug,name,description,category,icon FROM tools WHERE published=1 ORDER BY created_at DESC"
  ).all();
  return json({ tools: rows.results || [] }, 200, { "Cache-Control": "public, max-age=60, s-maxage=60" });
}
