import { htmlEscape } from "../_lib/admin.js";

const SITE = "https://toolz.run.place";

export async function onRequest({ params, env }) {
  if (!env.DB) return new Response("Tool service is not configured.", { status: 503 });
  const slug = String(params.slug || "");
  const tool = await env.DB.prepare(
    "SELECT slug,name,description,category,html,updated_at FROM tools WHERE slug=? AND published=1"
  ).bind(slug).first();

  if (!tool) {
    return new Response("Tool not found.", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex"
      }
    });
  }

  const canonical = SITE + "/tools/" + encodeURIComponent(tool.slug) + "/";
  const name = String(tool.name || "Online Tool");
  const description = String(tool.description || "Use this free online utility from Toolz.");
  const metaDescription = description.length > 160 ? description.slice(0, 157).trimEnd() + "..." : description;
  const title = htmlEscape(name);
  const safeDescription = htmlEscape(metaDescription);
  const category = htmlEscape(tool.category || "Utilities");

  const bytes = new TextEncoder().encode(tool.html);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  const encoded = btoa(binary);

  const applicationSchema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name,
    description: metaDescription,
    url: canonical,
    applicationCategory: category,
    operatingSystem: "Web browser",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    publisher: { "@type": "Organization", name: "Toolz", url: SITE + "/" }
  }).replace(/</g, "\\u003c");

  const breadcrumbSchema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Toolz", item: SITE + "/" },
      { "@type": "ListItem", position: 2, name, item: canonical }
    ]
  }).replace(/</g, "\\u003c");

  const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="description" content="${safeDescription}">
<title>${title} | Free Online Tool | Toolz</title>
<link rel="canonical" href="${canonical}">
<meta name="theme-color" content="#08080d">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Toolz">
<meta property="og:title" content="${title} | Toolz">
<meta property="og:description" content="${safeDescription}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE}/android-chrome-512x512.png">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${title} | Toolz">
<meta name="twitter:description" content="${safeDescription}">
<meta name="twitter:image" content="${SITE}/android-chrome-512x512.png">
<script type="application/ld+json">${applicationSchema}</script>
<script type="application/ld+json">${breadcrumbSchema}</script>
<style>
:root{color-scheme:dark;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;background:#08080d;color:#fff}
*{box-sizing:border-box}body{margin:0;min-width:320px;background:radial-gradient(ellipse at 10% 0%,#a855f718,transparent 35%),#08080d;color:#fff}
header{height:58px;display:flex;align-items:center;padding:0 18px;border-bottom:1px solid #302838;background:#101017}
.brand{font-weight:900;text-decoration:none;color:#fff}.brand b{color:#f59e0b}.back{margin-left:auto;color:#fbbf24;text-decoration:none;font-size:12px}
main{width:min(1100px,calc(100% - 32px));margin:28px auto 18px}.intro{padding:22px;border:1px solid #302838;border-radius:16px;background:#101017}
.eyebrow{color:#f59e0b;font-size:10px;font-weight:850;letter-spacing:1.2px;text-transform:uppercase}
h1{margin:8px 0;font-size:clamp(25px,5vw,38px);letter-spacing:-1.2px}.intro p{max-width:850px;margin:0;color:#b8afc2;font-size:14px;line-height:1.8}
.meta-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:13px;color:#8e8495;font-size:11px}
.meta-row span{padding:5px 9px;border:1px solid #39313f;border-radius:999px}
.tool-shell{margin-top:18px;border:1px solid #302838;border-radius:14px;overflow:hidden;background:#101017}
.tool-label{padding:12px 15px;border-bottom:1px solid #302838;color:#b8afc2;font-size:11px;font-weight:800}
iframe{display:block;width:100%;height:min(850px,calc(100vh - 110px));min-height:620px;border:0;background:white}
footer{padding:18px;text-align:center;color:#716879;font-size:10px}footer a{color:#fbbf24;text-decoration:none}
@media(max-width:600px){main{width:calc(100% - 20px);margin-top:14px}.intro{padding:17px}iframe{min-height:680px;height:78vh}}
</style>
</head>
<body>
<header><a class="brand" href="/">T toolz<b>.run.place</b></a><a class="back" href="/">← All tools</a></header>
<main>
<section class="intro">
<div class="eyebrow">Free online utility · ${category}</div>
<h1>${title}</h1>
<p>${safeDescription}</p>
<div class="meta-row"><span>Free to use</span><span>No Toolz account required</span><span>Part of Toolz online toolkit</span></div>
</section>
<section class="tool-shell" aria-label="${title} tool">
<div class="tool-label">Use the tool below</div>
<iframe id="tool-frame" title="${title}" sandbox="allow-scripts allow-forms allow-downloads"></iframe>
</section>
</main>
<footer>More free utilities at <a href="/">Toolz.run.place</a>.</footer>
<script>
const binary=atob("${encoded}");
const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
document.getElementById("tool-frame").srcdoc=new TextDecoder().decode(bytes);
</script>
</body>
</html>`;

  return new Response(page, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Cache-Control": "public, max-age=60, s-maxage=300"
    }
  });
}
