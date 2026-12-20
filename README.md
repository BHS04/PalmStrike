# PalmStrike — The Gesture Arena

PalmStrike is a browser-based 3D fighting game where players use webcam hand gestures to control their fighters. It combines real-time hand tracking, a Three.js arena, local opponents, authoritative online rooms, customizable fighters, and optional room voice chat.

- **Play:** https://palmstrike.vercel.app
- **Repository:** https://github.com/BHS04/PalmStrike
- **Current development branch:** feature/room-voice-chat

> The live URL follows the production branch. Work on a feature branch may be ahead of the public build.

## Features

- Camera-first gesture combat using MediaPipe hand tracking.
- Two-hand movement, punches, guards, dodges, heavy strikes, and special attacks.
- Local fighting AI, arenas, fighter styles, customization, and match progression.
- Online authoritative rooms: 1v1, 4v4, and Battle Royale.
- Game packs for hand combat, sword duels, wrestling brawls, and sorcery-style combat.
- VRM avatar import, preset avatars, retargeted animation, and avatar persistence.
- Replays, daily trials, and player progression.
- Optional room voice chat through Cloudflare Realtime SFU on branches/environments where the voice backend is configured.

## Tech stack

| Area | Technology |
| --- | --- |
| Language | TypeScript |
| Frontend/build | Vite |
| 3D runtime | Three.js and xrblocks |
| Hand tracking | MediaPipe Tasks Vision |
| Local development server | Express, tsx, and ws |
| Hosted multiplayer | Cloudflare Workers and Durable Objects |
| Optional voice transport | Cloudflare Realtime SFU |
| Package manager | Bun |

## Requirements

- Bun (the repository CI uses Bun).
- A recent Node.js runtime for Node-based tooling and Worker syntax checks.
- A modern browser with WebGL and camera support.
- HTTPS for camera/microphone access outside localhost.

## Quick start

~~~bash
git clone https://github.com/BHS04/PalmStrike.git
cd PalmStrike
bun install --frozen-lockfile
cp .env.example .env.local
bun run dev
~~~

Open http://localhost:3000.

The local Express server hosts the Vite development middleware and the local authoritative room WebSocket/API. The example environment points the browser client at localhost so local rooms use the local server. To use the hosted multiplayer Worker while running the frontend locally, change VITE_ARENA_URL in .env.local to:

~~~text
https://palmstrike-arena.palmstrike-bhs04.workers.dev
~~~

Environment files are ignored by Git. Never commit .env.local or real credentials.

## Common commands

| Command | Purpose |
| --- | --- |
| bun run dev | Start the local app and local room server |
| bun run lint | Type-check browser and server TypeScript |
| bun run build | Build production frontend assets |
| bun run check:bundle | Enforce configured bundle-size budgets |
| node --check cloudflare/worker.js | Validate Worker JavaScript syntax |
| PORT=4173 bun run start | Serve the built app and local Node room server on port 4173 |

For the production server command, run bun run build first. The CI quality gate also smoke-tests /api/health and the served application.

There is no dedicated bun test script at present. Do not report type-check/build success as proof that physical-device camera, microphone, or multiplayer behavior has been tested.

## How to test

1. Open the game over HTTPS or localhost.
2. Use the in-game camera action and grant camera permission.
3. Put both hands in view with enough light and space to move.
4. Join a server room with another browser/device, then start a match.
5. For room voice, each fighter presses Join Voice during an active match and grants microphone permission. Use headphones to avoid feedback.
6. Verify mute, unmute, leave, reconnect, and the behavior when a device permission is denied.

Camera and microphone permissions are independent. The browser must receive a direct user action before PalmStrike requests either device. If the game is embedded, the parent page must also allow the relevant Permissions Policy features.

## Architecture overview

~~~text
Browser
  ├─ Three.js / xrblocks scene and fighter presentation
  ├─ MediaPipe gesture engine ← camera stream
  ├─ HUD, menus, avatar studio, replay UI
  └─ AuthoritativeRoomClient
       ├─ HTTP room discovery / voice API
       └─ WebSocket combat input and room snapshots
              │
              ▼
       Cloudflare Worker
          └─ Durable Object room simulation
              └─ Cloudflare Realtime SFU (optional voice)

Local development:
Browser → Express + Vite server (server.ts) → local WebSocket room simulation
~~~

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for module responsibilities and data flow.

## Repository map

~~~text
.
├── cloudflare/worker.js           # Hosted authoritative room Worker + Durable Object
├── docs/
│   ├── ARCHITECTURE.md            # System boundaries and data flow
│   ├── COMBAT_PHYSICS.md          # Simulation invariants and physics notes
│   ├── DEVELOPMENT.md             # Local workflows and manual checks
│   ├── ENVIRONMENT.md             # Environment variables and secrets
│   └── VOICE_CHAT_SETUP.md        # SFU setup and voice behavior
├── scripts/check-bundle-size.mjs  # Bundle budget check
├── server.ts                      # Local Express/Vite and room server
├── src/
│   ├── authoritativeClient.ts    # Hosted room API/WebSocket client
│   ├── gestureEngine.ts           # MediaPipe hand tracking and gestures
│   ├── mediaPermissions.ts        # Shared camera/microphone permission helpers
│   ├── voiceChat.ts               # Browser SFU publisher/subscriber
│   ├── fighterRig.ts              # Fighter model and animation presentation
│   ├── vrm*.ts                    # VRM loading, retargeting, presets, and storage
│   ├── hud.ts                     # Game HUD and UI orchestration
│   └── ...
├── AGENTS.md                      # Instructions for AI coding agents
├── CLAUDE.md / GEMINI.md          # Agent-specific entry points
└── package.json
~~~

## Development rules

Before changing code, read [AGENTS.md](AGENTS.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and the relevant feature document.

Important invariants:

- Keep the game camera/gesture-first. Do not add keyboard, mouse, touch, or gamepad combat controls unless the product owner explicitly asks for them.
- Keep CPU and low-end-device performance in mind. Avoid unnecessary high-poly assets, large always-loaded dependencies, and expensive per-frame work.
- Keep the local Node room simulation and Cloudflare Worker simulation behaviorally aligned.
- Keep server-authoritative combat on the server. The browser sends input intent; it must not decide authoritative damage, position, or match outcomes.
- Route camera/microphone capture through src/mediaPermissions.ts and start requests directly from the corresponding user action.
- Never put Cloudflare secrets or private API keys in VITE_ variables or browser code.
- Update relevant docs when changing networking, simulation, permissions, or deployment configuration.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Development workflow](docs/DEVELOPMENT.md)
- [Environment and secrets](docs/ENVIRONMENT.md)
- [Combat physics](docs/COMBAT_PHYSICS.md)
- [Room voice chat](docs/VOICE_CHAT_SETUP.md)
- [Contribution guide](CONTRIBUTING.md)
- [AI agent instructions](AGENTS.md)
- [Security policy](SECURITY.md)

## License

The original PalmStrike project code is licensed under the MIT License. See [LICENSE](LICENSE). Third-party packages, fonts, models, textures, and other external assets remain subject to their respective licenses and terms.
