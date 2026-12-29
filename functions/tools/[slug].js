import { htmlEscape } from "../_lib/admin.js";

export async function onRequest({ params, env }) {
  if (!env.DB) return new Response("Tool service is not configured.", { status: 503 });
  const slug = String(params.slug || "");
  const tool = await env.DB.prepare("SELECT name,html FROM tools WHERE slug=? AND published=1").bind(slug).first();
  if (!tool) return new Response("Tool not found.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const bytes = new TextEncoder().encode(tool.html);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const encoded = btoa(binary);
  const title = htmlEscape(tool.name);
  const page = \`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#08080d"><title>\${title} | Toolz</title><style>*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:#08080d;color:#fff;font-family:Inter,system-ui,sans-serif}.bar{height:58px;display:flex;align-items:center;gap:12px;padding:0 20px;border-bottom:1px solid #302838;background:#101017}.brand{font-weight:900;letter-spacing:-.5px}.brand b{color:#f59e0b}.back{margin-left:auto;color:#fbbf24;text-decoration:none;font-size:12px;font-weight:700}iframe{display:block;width:100%;height:calc(100vh - 58px);border:0;background:white}</style></head><body><header class="bar"><div class="brand">T toolz<b>.run.place</b></div><a class="back" href="/">← All tools</a></header><iframe id="tool-frame" title="\${title}" sandbox="allow-scripts allow-forms allow-downloads"></iframe><script>const encoded="\${encoded}";const binary=atob(encoded);const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));document.getElementById("tool-frame").srcdoc=new TextDecoder().decode(bytes);</script></body></html>\`;
  return new Response(page, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Cache-Control": "public, max-age=60"
    }
  });
}
