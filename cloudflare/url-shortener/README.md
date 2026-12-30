# Toolz Link URL Shortener

This directory contains the Cloudflare Worker and D1 schema for Toolz Link.

## Components

- `url-shortener.html`: static Toolz frontend.
- `src/index.js`: Worker API and short-link handler.
- `migrations/0001_initial.sql`: D1 schema.
- `wrangler.toml`: Worker and D1 binding template.

## Cloudflare setup

1. In Cloudflare, create a D1 database named `toolz-link-db`.
2. Copy its database ID into `wrangler.toml`.
3. Apply both migrations to the D1 database in order (0001, then 0002), using the Cloudflare D1 Console or Wrangler. The second migration adds `expires_at`.
4. Deploy the Worker:
   `npx wrangler deploy`
5. Add the custom domain `api.toolz.run.place` to the Worker.
6. Add a Worker route for `toolz.run.place/s/*` to the same Worker. Keep the existing Toolz Pages site on all other paths.
7. Set a strong secret binding named `RATE_LIMIT_SALT` using `npx wrangler secret put RATE_LIMIT_SALT`.

The frontend expects the API at `https://api.toolz.run.place`. The short-link handler expects requests for `https://toolz.run.place/s/{code}` to reach this Worker.

## Current functionality

- Create random short codes or custom aliases.
- Accept HTTP and HTTPS destinations with or without a scheme; missing schemes default to `https://`.
- Accept destination URLs up to 8,192 characters.
- Optional password protection using PBKDF2-SHA-256 with a unique random salt.
- Password verification before redirect.
- Per-link, per-visitor failed-unlock attempt throttling.
- User-selected expiration from 1 to 30 days, enforced by the Worker. Expired links return HTTP 410 and cannot redirect or unlock.
- Click counter for successful redirects.

## Before public launch

- Add Cloudflare Turnstile or another abuse-control mechanism to link creation.
- Add an abuse-report and takedown workflow.
- Add automated tests and monitoring.
- Consider stricter domain reputation checks and operational abuse review.
- Configure Worker rate limiting at the Cloudflare edge.

Do not treat a short link or password gate as a guarantee that a destination is safe. Never share a password in the same message as its protected link when the recipient needs meaningful separation.
