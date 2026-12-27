# Boot Camp online backend (Cloudflare Worker)

The Supabase project this game used (`txrecpwlkdsyizulqnmn.supabase.co`) no longer exists
(public DNS returns NXDOMAIN and the TLS connection is closed), so cloud profiles,
online 5v5 War rooms, public PvP matchmaking, co-op rooms and online races could not connect.

`cloudflare/worker.js` runs the same `bootcamp-command` service from
`supabase/functions/bootcamp-command/` on Cloudflare Workers, with a SQLite Durable Object
in place of the Supabase tables. The request/response protocol is unchanged.

Live URL: https://bootcamp-command.l3v3l29.workers.dev

- `GET /health` returns the same health fields as the old function.
- `POST /` accepts `{ action, payload, token }` exactly like the old function.
- Allowed origins: the iOS app (`capacitor://localhost`), `https://level29ent.github.io`,
  localhost dev servers, plus any in `BOOTCAMP_ALLOWED_ORIGINS`.

Build: `npx esbuild cloudflare/worker.js --bundle --format=esm --platform=browser --target=es2022 --outfile=cloudflare/.build/worker.js`
Deploy: `npx wrangler deploy --config cloudflare/wrangler.jsonc`

Cloud profiles created on the old Supabase project cannot be restored, because that
database is gone. Players create a new optional cloud profile.
