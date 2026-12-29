import { json, fail } from "../../_lib/admin.js";
export async function onRequest({ request, env }) {
  if (request.method !== "GET") return fail("Method not allowed.",405);
  if (!env.DB) return fail("Database not configured.",503);
  const row=await env.DB.prepare("SELECT COUNT(*) AS total FROM admins").first();
  return json({ initialized:Number(row?.total||0)>0 });
}
