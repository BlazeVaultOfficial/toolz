const SITE = "https://toolz.run.place";

const STATIC_URLS = [
  ["/", "2026-12-30", "1.0"],
  ["/nic-checker.html", "2026-09-16", "0.8"],
  ["/qrcode.html", "2026-09-16", "0.8"],
  ["/imagecom.html", "2026-09-16", "0.8"],
  ["/mp4mp3.html", "2026-09-16", "0.8"],
  ["/youtube-download.html", "2026-09-18", "0.8"],
  ["/url-encoder-decoder.html", "2026-09-21", "0.8"],
  ["/privacy.html", "2026-09-21", "0.5"],
  ["/contacts.html", "2026-09-21", "0.5"],
  ["/ip-checker.html", "2026-09-30", "0.8"],
  ["/ocr.html", "2026-09-30", "0.8"],
  ["/image-privacy-scanner-pro.html", "2026-09-30", "0.8"],
  ["/country-analytics.html", "2026-09-30", "0.8"],
  ["/global-tv.html", "2026-10-14", "0.8"],
  ["/pdf-merger.html", "2026-11-03", "0.8"],
  ["/global-radio/", "2026-11-18", "0.8"],
  ["/internet-speed-test.html", "2026-12-23", "0.8"],
  ["/linkshield-pro.html", "2026-12-29", "0.8"],
  ["/json-master.html", "2026-12-30", "0.8"],
  ["/about-developer.html", "2026-12-30", "0.5"],
  ["/guides/", "2026-12-30", "0.7"],
  ["/guides/compress-images-online.html", "2026-12-30", "0.7"],
  ["/guides/merge-pdf-files-online.html", "2026-12-30", "0.7"],
  ["/guides/create-qr-codes.html", "2026-12-30", "0.7"],
  ["/guides/extract-text-from-images.html", "2026-12-30", "0.7"],
  ["/guides/url-encoding-guide.html", "2026-12-30", "0.7"]
];

const xmlEscape = value => String(value).replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
}[char]));

export async function onRequest({ env }) {
  const urls = new Map();
  for (const [path, lastmod, priority] of STATIC_URLS) {
    urls.set(SITE + path, { lastmod, priority });
  }

  if (env.DB) {
    try {
      const result = await env.DB.prepare(
        "SELECT slug,updated_at FROM tools WHERE published=1 ORDER BY updated_at DESC"
      ).all();
      for (const tool of result.results || []) {
        const slug = String(tool.slug || "");
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) continue;
        const timestamp = Number(tool.updated_at || 0);
        const lastmod = timestamp > 0
          ? new Date(timestamp * 1000).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10);
        urls.set(SITE + "/tools/" + encodeURIComponent(slug) + "/", { lastmod, priority: "0.8" });
      }
    } catch (error) {
      // Keep the static sitemap available if the database is temporarily unavailable.
    }
  }

  const entries = [...urls.entries()].map(([loc, data]) =>
    "<url><loc>" + xmlEscape(loc) + "</loc><lastmod>" + xmlEscape(data.lastmod) +
    "</lastmod><priority>" + xmlEscape(data.priority) + "</priority></url>"
  ).join("");

  const body = '<?xml version="1.0" encoding="UTF-8"?>' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries + "</urlset>";

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300"
    }
  });
}
