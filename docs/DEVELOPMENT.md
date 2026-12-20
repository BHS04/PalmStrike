# Development workflow

## Prerequisites

Install Bun and a recent Node.js runtime. The project lockfile is bun.lock; use Bun to install dependencies and run scripts.

## First run

~~~bash
bun install --frozen-lockfile
cp .env.example .env.local
bun run dev
~~~

Open http://localhost:3000.

The development command starts server.ts. Express serves the Vite middleware and local room routes/WebSocket on the same port.

## Select the multiplayer backend

The browser reads VITE_ARENA_URL:

- http://localhost:3000 uses the local Node room server.
- https://palmstrike-arena.palmstrike-bhs04.workers.dev uses the hosted Cloudflare Worker.
- If the value is omitted, src/authoritativeClient.ts defaults to the hosted Worker.

Set the value in .env.local and restart the development server after changing it.

The local Node server provides local room simulation but does not currently implement the Cloudflare Realtime SFU voice API. Use a Worker-backed environment for voice testing.

## Quality gate

~~~bash
bun run lint
node --check cloudflare/worker.js
bun run build
bun run check:bundle
~~~

The repository GitHub Actions workflow runs these checks and a production-server smoke test. It currently type-checks; it is not a complete unit/integration/browser test suite.

## Production-mode server smoke check

Build first, then start the Express server:

~~~bash
bun run build
NODE_ENV=production PORT=4173 bun run start
~~~

In another terminal:

~~~bash
curl --fail http://127.0.0.1:4173/api/health
curl --fail http://127.0.0.1:4173/ | grep PalmStrike
~~~

Stop the server with Ctrl+C.

## Manual test checklist

### Camera and gestures

- Test an allowed and a previously denied camera permission.
- Test on localhost and on the HTTPS preview.
- Test no-camera and camera-in-use scenarios when possible.
- Test front camera orientation, lighting, hand visibility, and two-hand movement.
- Check GPU-to-CPU MediaPipe delegate fallback.

### Online rooms

- Use two different devices or separate browser profiles.
- Create and join each room type that changed.
- Verify lobby/team/spectator behavior and match start.
- Check disconnect/rejoin and room cleanup.
- Test combat near ring edges and overlapping fighter positions.

### Voice

- Join voice only after a player gesture.
- Use headphones and two devices.
- Verify join, remote audio, mute, unmute, leave, browser autoplay behavior, and disconnect cleanup.
- Test blocked microphone permissions and embedded-frame policy errors.
- Confirm that spectators cannot publish.

Do not mark hardware-dependent behavior as tested based only on a TypeScript check or production build.

## Safe change workflow

- Make one focused change at a time.
- Keep the local Node and Cloudflare Worker simulation implementations aligned.
- Add/update documentation alongside protocol and configuration changes.
- Run the quality gate before proposing a merge.
- Do not modify production bindings, secrets, deployments, or data unless explicitly authorized.
