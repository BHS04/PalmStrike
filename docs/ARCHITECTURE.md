# Architecture

This document describes the current code layout and runtime boundaries. Keep it updated when responsibilities move.

## Runtime topology

### Browser

The browser owns presentation and input interpretation:

- Three.js and xrblocks create the 3D scene and render fighters, arenas, effects, and cameras.
- MediaPipe Tasks Vision runs hand landmark detection in the browser.
- The gesture engine translates observed hand motion/poses into normalized movement and combat intent.
- HUD and modal modules present settings, room flows, fighter customization, VRM tools, replay controls, and status.
- The authoritative room client sends input intent and consumes authoritative snapshots/events.
- Optional voice chat captures one microphone stream and exchanges audio tracks through Cloudflare Realtime SFU.

The browser is not authoritative for online match outcomes.

### Local development runtime

server.ts creates one Express HTTP server. In development it attaches Vite middleware to the same server and exposes the local room API/WebSocket. The local Node server is useful for working on the app and local room simulation.

The browser client reads VITE_ARENA_URL. Set it to http://localhost:3000 to use the local Node room server. If it points to the hosted Worker, the browser uses that remote service even though the frontend itself is local.

The local Node server currently does not implement the Cloudflare Realtime SFU voice endpoints. Test voice against an environment backed by the configured Cloudflare Worker.

### Hosted multiplayer runtime

src/authoritativeClient.ts uses HTTP for room discovery/voice operations and WebSocket for real-time room traffic. Its default arena endpoint is the PalmStrike Cloudflare Worker.

cloudflare/worker.js routes requests to Cloudflare Durable Objects. Each room is represented by a Durable Object and owns the authoritative room simulation/state. The Worker also owns room/voice authorization and calls Cloudflare Realtime SFU using server-only credentials.

### Voice media path

1. A fighter presses Join Voice.
2. The browser requests microphone access from that user action.
3. The client obtains room-scoped authorization from the Worker.
4. The browser publishes its audio-only track to Cloudflare Realtime SFU.
5. The client discovers other voice publishers in the same authorized room and subscribes to them.
6. Leave/disconnect stops local tracks and asks the Worker to discard server-side sessions.

Voice audio does not travel over the combat WebSocket. PalmStrike's voice feature does not record or transcribe audio.

## Important modules

| Path | Responsibility |
| --- | --- |
| src/index.ts | Game orchestration, lifecycle, scene setup, and HUD callbacks |
| src/gestureEngine.ts | MediaPipe initialization, hand landmarks, pose/movement interpretation |
| src/mediaPermissions.ts | Shared camera/microphone access and browser-facing error mapping |
| src/authoritativeClient.ts | Browser HTTP/WebSocket client for hosted rooms |
| src/voiceChat.ts | Browser publisher/subscriber WebRTC sessions and remote audio |
| src/hud.ts | HUD rendering and high-level menu callback integration |
| src/onlineRoomModal.ts | Online room creation, joining, and room configuration UI |
| src/fighterRig.ts | Fighter presentation, skeletal rigs, and animation |
| src/vrmAvatar.ts | VRM loading and avatar controller |
| src/vrmRetargeter.ts | VRM bone/animation retargeting |
| src/vrmPresets.ts | Built-in VRM preset definitions |
| src/vrmStore.ts | Persistence for user avatar data |
| server.ts | Local Express/Vite host and local Node room simulation |
| cloudflare/worker.js | Hosted Worker, Durable Object rooms, room APIs, and SFU integration |

## Authoritative simulation

There are two simulation implementations:

- server.ts for local development.
- cloudflare/worker.js for hosted multiplayer.

Keep them behaviorally aligned. The browser should send bounded input intent, not authoritative fighter state. Keep validation and game rules on the server side.

Read docs/COMBAT_PHYSICS.md for movement normalization, analytic knockback decay, ring constraints, overlap handling, and manual physics checks.

## Persistence and compatibility

- Browser player identity and local progression use browser storage through the storage/client modules.
- Durable Objects retain room data/state between object invocations.
- When restoring persisted state, support missing fields from older state snapshots with safe defaults.
- Do not rename persistent keys or change serialized shapes without a compatibility path.

## Browser media permissions

Camera access is needed for gesture gameplay. Microphone access is optional and separate. Keep all capture requests in src/mediaPermissions.ts, triggered directly from the user's click/tap handler.

There are multiple permission layers:

1. Secure context: camera/microphone APIs generally require HTTPS or localhost.
2. Browser site permission: the user can block camera or microphone in browser settings.
3. Embedding policy: iframe allow attributes and the embedding site's HTTP Permissions-Policy can limit access.
4. Host-platform metadata: metadata.json declares permissions requested by platforms that consume the metadata.

A metadata change does not alter the actual HTTP response headers sent by a hosting platform. When a failure occurs, diagnose the layer rather than blindly changing headers.

## Change checklist

Before modifying a cross-runtime feature, identify all affected pieces:

- Browser client/UI.
- Local Node implementation.
- Cloudflare Worker/Durable Object implementation.
- Persisted state compatibility.
- Environment variables/secrets.
- Manual browser/device checks.
- User/developer documentation.
