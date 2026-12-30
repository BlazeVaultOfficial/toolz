/* Toolz central maintenance router for GitHub Pages.
   The maintenance screen lives in /maintenance.html, not inside individual pages.
   This is browser-side routing only; GitHub Pages cannot return HTTP 503 or block source/assets. */
(() => {
  "use strict";
  const API = "https://toolz-admin-api.lakninduk.workers.dev/api/maintenance/status";
  const path = window.location.pathname || "/";
  if (/^\/(admin|api|functions)(\/|$)/i.test(path) || path === "/maintenance.html") return;

  const staticAliases = new Set([
    "/about-developer/", "/contacts/", "/privacy/", "/guides/",
    "/global-tv/", "/global-radio/", "/world-live-cams/",
    "/internet-speed-test/", "/image-privacy-scanner-pro/",
    "/url-encoder-decoder/", "/json-master/"
  ]);
  function normalizePath(value) {
    let clean = value.replace(/\/index\.html$/i, "/");
    if (clean === "/index.html" || clean === "") clean = "/";
    if (!clean.endsWith("/") && !/\.[a-z0-9]+$/i.test(clean)) clean += "/";
    if (/^\/[a-z0-9-]+\.html$/i.test(clean)) {
      const alias = clean.replace(/\.html$/i, "/");
      if (staticAliases.has(alias)) clean = alias;
    }
    return clean;
  }

  fetch(API + "?path=" + encodeURIComponent(normalizePath(path)), {
    method: "GET", cache: "no-store", credentials: "omit",
    headers: { "Accept": "application/json" }
  })
    .then(response => {
      if (!response.ok) throw new Error("Maintenance status unavailable");
      return response.json();
    })
    .then(data => {
      if (!data || data.active !== true) return;
      const current = window.location.pathname + window.location.search + window.location.hash;
      const target = "/maintenance.html?return=" + encodeURIComponent(current) +
        "&path=" + encodeURIComponent(normalizePath(path));
      window.location.replace(target);
    })
    .catch(() => {
      // Fail open: an unavailable status API must not lock visitors out.
    });
})();
