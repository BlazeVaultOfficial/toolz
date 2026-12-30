export async function onRequest(context) {
  const request = context.request;
  // Maintenance gate: fail open if the status API is temporarily unavailable.
  const path = new URL(request.url).pathname;
  if (request.method === "GET" && (request.headers.get("Accept") || "").includes("text/html") && !path.startsWith("/admin") && !path.startsWith("/api/")) {
    try {
      const statusUrl = new URL("https://toolz-admin-api.lakninduk.workers.dev/api/maintenance/status");
      statusUrl.searchParams.set("path", path);
      const statusResponse = await fetch(statusUrl.toString(), { headers: { "Accept": "application/json" } });
      if (statusResponse.ok) {
        const state = await statusResponse.json();
        if (state && state.active) {
          const deactivated = state.screenType === "deactivated";
          const heading = deactivated ? "Temporarily Deactivated" : "Under Maintenance";
          const detail = deactivated ? "This page is temporarily unavailable." : "We’re improving Toolz. Please try again later.";
          const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#171719"><title>${heading} | Toolz</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:22px;background:radial-gradient(ellipse at 15% 10%,#c9827d26,transparent 40%),#171719;color:#f5f2f1;font-family:Inter,system-ui,sans-serif}.card{width:min(100%,520px);padding:clamp(28px,7vw,48px);text-align:center;border:1px solid #3b393c;border-radius:22px;background:#222225;box-shadow:0 24px 80px #0008}.mark{width:48px;height:48px;margin:auto auto 18px;display:grid;place-items:center;border-radius:15px;background:#c9827d;color:#171719;font-size:24px;font-weight:950}small{color:#c9827d;font-weight:900;letter-spacing:2px;text-transform:uppercase}h1{font-size:clamp(28px,7vw,42px);letter-spacing:-1.5px;margin:14px 0 10px}p{color:#b9b1b0;line-height:1.7;font-size:14px}</style></head><body><main class="card"><div class="mark">T</div><small>Toolz status</small><h1>${heading}</h1><p>${detail}</p></main></body></html>`;
          return new Response(page, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "3600", "X-Robots-Tag": "noindex, nofollow" } });
        }
      }
    } catch (error) { console.warn("Maintenance status check failed; serving page normally.", error); }
  }
  const response = await context.next();
  const contentType = response.headers.get("content-type") || "";
  if (request.method !== "GET" || !contentType.includes("text/html")) return response;

  const cookie = request.headers.get("Cookie") || "";
  if (cookie.split(";").some(part => part.trim().startsWith("toolz_return_seen="))) return response;

  const style = `
    <style>
      #toolz-return-screen{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:22px;background:radial-gradient(ellipse at 18% 12%,#a855f72b,transparent 40%),radial-gradient(ellipse at 85% 85%,#f59e0b24,transparent 38%),#08080d;color:#fff;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;opacity:1;transition:opacity .38s ease}
      #toolz-return-screen .tr-card{width:min(100%,520px);padding:clamp(28px,7vw,48px);text-align:center;border:1px solid #3a2b48;border-radius:25px;background:linear-gradient(145deg,#191421,#0e0d14);box-shadow:0 24px 90px #0009;animation:tr-rise .55s cubic-bezier(.2,.8,.2,1) both}
      #toolz-return-screen .tr-mark{width:48px;height:48px;margin:0 auto 18px;display:grid;place-items:center;border-radius:15px;background:linear-gradient(135deg,#f59e0b,#a855f7);color:#09080d;font-size:24px;font-weight:950}
      #toolz-return-screen .tr-status{font-size:10px;font-weight:900;letter-spacing:2px;color:#fbbf24;text-transform:uppercase}
      #toolz-return-screen h2{margin:14px 0 9px;font-size:clamp(29px,7vw,43px);letter-spacing:-1.5px}
      #toolz-return-screen p{margin:0;color:#b8afc2;font-size:13px;line-height:1.75}
      #toolz-return-screen .tr-dots{display:flex;justify-content:center;gap:6px;margin-top:22px}
      #toolz-return-screen .tr-dots i{width:6px;height:6px;border-radius:50%;background:#f59e0b;animation:tr-pulse .7s ease-in-out infinite alternate}
      #toolz-return-screen .tr-dots i:nth-child(2){animation-delay:.15s}#toolz-return-screen .tr-dots i:nth-child(3){animation-delay:.3s}
      @keyframes tr-rise{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}
      @keyframes tr-pulse{to{opacity:.25;transform:translateY(-4px)}}
      #toolz-return-note{position:fixed;z-index:2147483646;left:50%;bottom:22px;transform:translate(-50%,18px);width:max-content;max-width:calc(100vw - 28px);padding:12px 17px;border:1px solid #493653;border-radius:14px;background:#17121f;color:#f5eefa;font:600 12px/1.5 Inter,system-ui,sans-serif;box-shadow:0 12px 40px #0008;opacity:0;transition:opacity .3s,transform .3s;text-align:center}
      #toolz-return-note.tr-show{opacity:1;transform:translate(-50%,0)}
      @media(prefers-reduced-motion:reduce){#toolz-return-screen .tr-card,#toolz-return-screen .tr-dots i{animation:none!important}#toolz-return-screen,#toolz-return-note{transition:none!important}}
    </style>`;

  const markup = `
    <div id="toolz-return-screen" role="status" aria-live="polite">
      <div class="tr-card">
        <div class="tr-mark">T</div>
        <div class="tr-status">System update complete</div>
        <h2>We’re back online.</h2>
        <p>Sorry for the interruption while Toolz was under maintenance. Thanks for your patience.</p>
        <div class="tr-dots"><i></i><i></i><i></i></div>
      </div>
    </div>`;

  const script = `
    <script>
      (() => {
        const screen = document.getElementById("toolz-return-screen");
        if (!screen) return;
        window.setTimeout(() => {
          screen.style.opacity = "0";
          window.setTimeout(() => screen.remove(), 420);
          const note = document.createElement("div");
          note.id = "toolz-return-note";
          note.textContent = "Sorry for the interruption. Toolz is back online!";
          document.body.appendChild(note);
          requestAnimationFrame(() => note.classList.add("tr-show"));
          window.setTimeout(() => {
            note.classList.remove("tr-show");
            window.setTimeout(() => note.remove(), 350);
          }, 4200);
        }, 1100);
      })();
    </script>`;

  const transformed = new HTMLRewriter()
    .on("head", { element(element) { element.append(style, { html: true }); } })
    .on("body", { element(element) { element.prepend(markup, { html: true }); element.append(script, { html: true }); } })
    .transform(response);

  const headers = new Headers(transformed.headers);
  headers.append("Set-Cookie", "toolz_return_seen=1; Max-Age=31536000; Path=/; Secure; SameSite=Lax");
  headers.set("Cache-Control", "private, no-store");
  return new Response(transformed.body, {
    status: transformed.status,
    statusText: transformed.statusText,
    headers
  });
}
