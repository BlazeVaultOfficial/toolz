/* Toolz browser-side maintenance gate for GitHub Pages.
   This is a visitor-facing overlay, not server-side access control. */
(() => {
  "use strict";

  const API = "https://toolz-admin-api.lakninduk.workers.dev/api/maintenance/status";
  const pathname = window.location.pathname || "/";
  if (/^\/(admin|api|functions)(\/|$)/i.test(pathname)) return;

  const staticRoutes = new Set([
    "/", "/about-developer/", "/contacts/", "/privacy/", "/guides/",
    "/global-tv/", "/global-radio/", "/world-live-cams/",
    "/internet-speed-test/", "/image-privacy-scanner-pro/",
    "/url-encoder-decoder/", "/json-master/"
  ]);

  function resolveStatusPath(path) {
    let clean = path.replace(/\/index\.html$/i, "/");
    if (clean === "/index.html" || clean === "") clean = "/";
    if (!clean.endsWith("/") && !/\.[a-z0-9]+$/i.test(clean)) clean += "/";
    if (/^\/[a-z0-9-]+\.html$/i.test(clean)) {
      const alias = clean.replace(/\.html$/i, "/");
      if (staticRoutes.has(alias)) clean = alias;
    }
    return clean;
  }

  function showMaintenance(screenType) {
    if (!document.body || document.getElementById("toolz-maintenance-screen")) return;

    const deactivated = screenType === "deactivated";
    const overlay = document.createElement("main");
    overlay.id = "toolz-maintenance-screen";
    overlay.setAttribute("role", "alert");
    overlay.setAttribute("aria-live", "assertive");
    overlay.innerHTML = `
      <div class="toolz-maintenance-card">
        <div class="toolz-maintenance-mark" aria-hidden="true">T</div>
        <div class="toolz-maintenance-kicker">TOOLZ · SYSTEM NOTICE</div>
        <h1>${deactivated ? "Temporarily Deactivated" : "Under Maintenance"}</h1>
        <p>${deactivated
          ? "This page is temporarily unavailable. Please check back later."
          : "We’re making improvements to Toolz. This page will be available again soon."}</p>
        <div class="toolz-maintenance-status"><span></span> ${deactivated ? "Service paused" : "System maintenance in progress"}</div>
        <small>Thank you for your patience.</small>
      </div>`;
    const style = document.createElement("style");
    style.id = "toolz-maintenance-styles";
    style.textContent = `
      html.toolz-maintenance-active, html.toolz-maintenance-active body {
        overflow: hidden !important;
      }
      #toolz-maintenance-screen {
        position: fixed; inset: 0; z-index: 2147483647; display: grid;
        place-items: center; padding: 24px; box-sizing: border-box;
        background: radial-gradient(ellipse at 50% 0%, #292018 0%, #111116 46%, #08080d 100%);
        color: #f5f5f5; font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        text-align: center; overflow: auto;
      }
      #toolz-maintenance-screen * { box-sizing: border-box; }
      #toolz-maintenance-screen .toolz-maintenance-card {
        width: min(100%, 520px); padding: 42px 30px; border: 1px solid rgba(245,158,11,.22);
        border-radius: 24px; background: rgba(20,20,27,.88);
        box-shadow: 0 24px 90px rgba(0,0,0,.42);
      }
      #toolz-maintenance-screen .toolz-maintenance-mark {
        width: 54px; height: 54px; display: grid; place-items: center; margin: 0 auto 22px;
        border-radius: 16px; background: linear-gradient(135deg,#f59e0b,#a855f7);
        color: #111; font-size: 27px; font-weight: 900;
      }
      #toolz-maintenance-screen .toolz-maintenance-kicker {
        color: #f5b94c; font-size: 11px; font-weight: 800; letter-spacing: .2em;
      }
      #toolz-maintenance-screen h1 { margin: 14px 0 12px; font-size: clamp(27px,6vw,40px); line-height: 1.12; }
      #toolz-maintenance-screen p { margin: 0 auto; max-width: 390px; color: #b9bac5; font-size: 15px; line-height: 1.7; }
      #toolz-maintenance-screen .toolz-maintenance-status {
        display: inline-flex; align-items: center; gap: 9px; margin: 26px 0 20px;
        padding: 10px 14px; border: 1px solid rgba(245,158,11,.2); border-radius: 999px;
        background: rgba(245,158,11,.07); color: #e8d2a8; font-size: 12px;
      }
      #toolz-maintenance-screen .toolz-maintenance-status span {
        width: 7px; height: 7px; border-radius: 50%; background: #f59e0b;
        box-shadow: 0 0 12px #f59e0b;
      }
      #toolz-maintenance-screen small { display: block; color: #777985; font-size: 12px; }
      @media (max-width: 480px) {
        #toolz-maintenance-screen .toolz-maintenance-card { padding: 34px 22px; }
      }`;
    document.head.appendChild(style);
    document.documentElement.classList.add("toolz-maintenance-active");
    document.body.appendChild(overlay);

    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex,nofollow";
    document.head.appendChild(robots);
  }

  fetch(API + "?path=" + encodeURIComponent(resolveStatusPath(pathname)), {
    method: "GET",
    cache: "no-store",
    credentials: "omit",
    headers: { "Accept": "application/json" }
  })
    .then(response => {
      if (!response.ok) throw new Error("Maintenance status unavailable");
      return response.json();
    })
    .then(data => {
      if (data && data.active === true) showMaintenance(data.screenType);
    })
    .catch(() => {
      // Fail open: a temporary API/network issue must not lock visitors out.
    });
})();
