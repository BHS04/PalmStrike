# PalmStrike — AI coding agent instructions

These instructions apply to the entire repository. Read them before editing code. Follow any more specific instructions in a nested AGENTS.md if one is added later.

## Product intent

PalmStrike is a camera-first, browser-based 3D fighting game. The core interaction is webcam hand gesture control. Preserve the simple player-facing experience; do not add keyboard, mouse, touch, or gamepad combat input unless the product owner explicitly requests a change.

The project should remain usable on ordinary computers, including machines without a powerful GPU. Prefer measured, bounded CPU/GPU work and lazy loading over adding heavyweight systems.

## Before changing code

1. Read this file and the relevant docs under docs/.
2. Inspect the existing implementation and nearby call sites before designing a new abstraction.
3. Identify which runtime owns the behavior: browser, local Node server, Cloudflare Worker/Durable Object, or Cloudflare Realtime SFU.
4. Make the smallest complete change. Avoid broad rewrites and unrelated UI redesigns.
5. Preserve existing player saves and persisted room state when changing schemas. Add backward-compatible defaults/migrations where required.

## Architecture rules

- Browser orchestration and scene setup live primarily in src/index.ts.
- Three.js/xrblocks rendering and fighter presentation should remain separate from authoritative match decisions.
- src/gestureEngine.ts owns MediaPipe hand-tracking and gesture interpretation.
- src/mediaPermissions.ts is the shared entry point for camera and microphone capture. Do not add direct getUserMedia calls elsewhere without a clear reason and corresponding tests/docs.
- src/authoritativeClient.ts owns browser communication with the hosted authoritative room API and WebSocket.
- src/voiceChat.ts owns client-side Cloudflare Realtime SFU publishing/subscribing and remote audio elements.
- server.ts is the local Express/Vite development host and local room simulation.
- cloudflare/worker.js is the hosted Worker entry point and Durable Object room/voice implementation.
- src/hud.ts and the modal files own player-facing UI. Keep labels short, plain-language, responsive, and touch-friendly.

## Multiplayer and simulation invariants

- The server is authoritative for fighter positions, movement, collision, damage, parries, knockback, KO, scoring, and match phase.
- Browser messages represent input intent only. Never trust client-supplied damage, health, positions, score, team authority, or match results.
- Keep the local Node simulation in server.ts and Cloudflare Worker simulation in cloudflare/worker.js behaviorally aligned.
- When changing movement, hit resolution, knockback, collision, ring bounds, respawn, or game-pack tuning, inspect and update both implementations.
- Preserve input validation, message-size limits, rate limits, room-capacity rules, and spectator restrictions.
- The current room modes are 1v1, 4v4, and royale. Do not silently change the meaning or capacity of existing mode identifiers.
- Maintain backward compatibility when restoring Durable Object fighter data; older snapshots may not contain newer fields.
- Keep voice media off the combat WebSocket. Voice uses its separate HTTPS API and Cloudflare Realtime SFU sessions.

Read docs/COMBAT_PHYSICS.md before changing simulation or collision behavior.

## Camera, microphone, and privacy

- Camera access is required for gesture combat. Microphone access is optional and should only be requested after the player selects Join Voice.
- Request capture synchronously from the user's click/tap handler. Do not await unrelated work before calling getUserMedia.
- Keep camera and microphone permissions separate. Do not request microphone merely to start the camera or vice versa.
- Use plain-language errors for denied permission, insecure context, blocked host-frame policy, missing devices, and devices already in use.
- Keep fallback constraints conservative. Do not request higher resolution or extra processing without a product/performance reason.
- Do not record, store, transcribe, or send microphone audio to analytics. Do not log media tokens, SDP secrets, or private room credentials.
- metadata.json declares host-platform frame permissions. An embed host may additionally need an iframe allow attribute and a compatible HTTP Permissions-Policy header. These are separate layers; changing metadata.json does not rewrite the deployed site's response headers.

Read docs/VOICE_CHAT_SETUP.md and docs/ENVIRONMENT.md before changing voice or media configuration.

## Security and configuration

- Never commit real credentials, Cloudflare App Secrets, bearer tokens, private API keys, or player voice tokens.
- VITE_ variables are bundled into browser-visible code. Treat every VITE_ value as public.
- Cloudflare Realtime credentials belong only in Worker secrets:
  - REALTIME_SFU_APP_ID
  - REALTIME_SFU_BEARER_TOKEN
- The Worker also expects the ROOMS Durable Object binding. Do not rename or replace bindings without coordinating the deployment configuration.
- Do not add a Wrangler configuration or deployment automation that changes production resources unless explicitly requested.
- Preserve .gitignore rules for .env files; only .env.example should be committed.

## TypeScript and code style

- Follow the strict TypeScript configuration and existing file conventions.
- Keep .ts extensions on relative TypeScript imports, matching the current Vite setup.
- Prefer explicit types at browser, WebSocket, Worker, and external API boundaries.
- Validate data received from browser messages, network requests, local storage, and external services.
- Avoid new dependencies unless they solve a real problem that cannot be handled cleanly with existing packages or browser APIs.
- Avoid per-frame allocations, repeated DOM creation, synchronous network work, and unbounded collections in the render/update loop.
- Preserve accessibility, keyboard navigation for menus, reduced motion where supported, readable error states, and responsive layouts. Menu accessibility does not imply adding keyboard combat controls.

## Documentation and completion

Update documentation when changing architecture, permissions, environment variables, network protocols, data formats, controls, or setup steps.

Run the relevant checks before claiming completion:

~~~bash
bun install --frozen-lockfile
bun run lint
node --check cloudflare/worker.js
bun run build
bun run check:bundle
~~~

For server changes, also run the local server smoke test:

~~~bash
PORT=4173 bun run start
~~~

Then check /api/health and the application page. Do not claim that the smoke test proves camera, microphone, WebRTC, or physical multiplayer behavior.

Manual checks remain necessary for camera permissions, gestures under different lighting, browser/device microphone access, multi-device room joins, voice mute/unmute/leave, and edge-case combat behavior.

## Working agreement

- Do not change production deployment, Cloudflare secrets, Worker bindings, or production data unless the user explicitly asks.
- Do not merge to main unless the user explicitly asks.
- Report exactly what was changed, which checks passed, and what still needs hands-on testing.
