# Environment and secrets

## Browser/client variable

| Variable | Default | Purpose | Sensitive? |
| --- | --- | --- | --- |
| VITE_ARENA_URL | https://palmstrike-arena.palmstrike-bhs04.workers.dev | HTTP and WebSocket base URL for authoritative room APIs | No; included in browser code |

VITE_ARENA_URL can be overridden in .env.local:

~~~bash
# Local Node room server
VITE_ARENA_URL=http://localhost:3000

# Or hosted Cloudflare Worker
VITE_ARENA_URL=https://palmstrike-arena.palmstrike-bhs04.workers.dev
~~~

VITE_ values are public. Never put credentials, private keys, bearer tokens, SFU secrets, or user secrets in them.

The repository .env.example contains a safe local-development example. Local .env files are ignored by Git.

## Local server variables

| Variable | Default | Purpose |
| --- | --- | --- |
| PORT | 3000 | HTTP/WebSocket port used by server.ts |
| NODE_ENV | not forced by the dev script | When production, serve the built dist directory; otherwise attach Vite development middleware |

For a production-mode local smoke check:

~~~bash
bun run build
NODE_ENV=production PORT=4173 bun run start
~~~

## Cloudflare Worker configuration

The hosted Worker expects these bindings/secrets:

| Name | Type | Purpose |
| --- | --- | --- |
| ROOMS | Durable Object namespace | Room and directory persistence/routing; class name is RoomHub |
| REALTIME_SFU_APP_ID | Secret text | Cloudflare Realtime SFU application ID |
| REALTIME_SFU_BEARER_TOKEN | Secret text | Cloudflare Realtime SFU App Secret/bearer credential |

Set the Realtime values as Cloudflare Worker secrets, not in a committed file. The App Secret must remain server-side. Do not include actual values in issue reports, logs, screenshots, or code.

The deployed Worker also has a compatibility date configured in Cloudflare. Deployment configuration and bindings are managed in the Cloudflare account; this repository does not currently include a Wrangler project configuration.

## Media permissions

- Camera: requested when the player enables gesture camera input.
- Microphone: requested only when a fighter selects Join Voice.
- HTTPS or localhost is required for normal browser camera/microphone access.
- Embedded pages may additionally need the parent iframe allow attribute and a suitable Permissions-Policy response header.

metadata.json requests camera and microphone access for platforms that honor that metadata. It is not an HTTP header and does not override browser site permission or the embedding page's policy.

## Adding variables

When a new variable is introduced:

1. Decide whether it is browser-public or server-only.
2. Prefer server-only storage for secrets.
3. Document its name, default, owner/runtime, and purpose here.
4. Add only safe placeholders/defaults to .env.example.
5. Never print secrets to CI logs or expose them in a frontend bundle.
