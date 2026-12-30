# Toolz maintenance controls: deployment steps

1. Apply the additional SQL at the end of `admin/schema.sql` to the existing D1 database bound as `DB`.
2. Merge the Worker route additions from `maintenance-worker-routes.js` into the existing deployed Worker. The snippet has two insertion points described in its comments. Do not replace the Worker with the snippet.
3. Deploy the Worker.
4. Deploy this repository through Cloudflare Pages with Functions enabled so `functions/_middleware.js` runs for public HTML requests. Keep `/admin/` outside the maintenance gate.
5. Test the public endpoint `/api/maintenance/status?path=/`, then test page-only mode, site-wide mode, and restoration.

The middleware returns HTTP 503, `Retry-After: 3600`, and `X-Robots-Tag: noindex, nofollow` when the status API confirms maintenance. It fails open if the status API is unavailable. Admin Studio is excluded.

Important: DNSExit can remain your DNS provider. However, this server-side 503 gate only applies when public requests actually pass through the Cloudflare Pages Functions deployment. A GitHub Pages deployment does not execute this middleware. Direct requests to the Worker-hosted tool iframe URLs also need an equivalent maintenance check inside the Worker before they are fully covered.
