# PalmStrike Room Voice Chat

Voice chat is optional, open-mic audio for fighters in an authoritative room. It does not record, transcribe, inspect, or filter what players say. Players control their own microphone with **Join Voice**, **Mute/Unmute**, and **Leave**.

## Media architecture

- The browser requests microphone permission only after the player presses **Join Voice**.
- Each fighter publishes one audio-only track to Cloudflare Realtime SFU.
- Each fighter receives the other active voice publications through a separate SFU subscription session.
- The browser never creates a peer-to-peer connection to another player. Voice media is routed through Cloudflare Realtime SFU; opponents do not receive one another's ICE candidates or direct network addresses.
- Combat movement and game state remain on the existing authoritative room WebSocket. Microphone media does not travel through that socket.
- Only connected fighters in the same room can publish or subscribe. Spectators cannot publish voice.

## Cloudflare production configuration

A Cloudflare **Realtime SFU** application has been created for PalmStrike production. The Worker `palmstrike-arena` has the following secret bindings configured:

- `REALTIME_SFU_APP_ID` — the Realtime SFU application's ID.
- `REALTIME_SFU_BEARER_TOKEN` — the Realtime SFU application's App Secret.

The App Secret is read only by the Worker. Neither secret value is committed to the repository, included in browser bundles, or sent to players.

Cloudflare's Realtime SFU connection API uses `https://rtc.live.cloudflare.com/v1/apps/{appId}`; the Worker creates publisher and subscriber sessions and performs the track publication/subscription and renegotiation calls. Use a separate SFU app for a future staging environment.

## Expected experience

1. A player joins a server room and starts or joins the match.
2. They press **Join Voice**. The browser asks for microphone permission.
3. Other fighters who have joined voice become audible as their publications are discovered.
4. **Mute** disables the local microphone track. **Unmute** restores it. **Leave** stops the microphone, closes both media connections, and removes the player's voice publication from room discovery.

Audio is not saved by PalmStrike. Voice activity does not affect match results or leaderboard records.

## Production release status

The voice-chat feature and combat physics/UI improvements are merged into `main`. The frontend is deployed at [palmstrike.vercel.app](https://palmstrike.vercel.app), and the `palmstrike-arena` Worker has the SFU secrets and production voice endpoints configured.

The automated release checks passed, including TypeScript checks, Worker syntax validation, production build, bundle budget, and production-server smoke test. These checks do not replace hands-on testing of microphone permissions, two-device voice, several simultaneous speakers, mute/unmute, and disconnect cleanup.

The eight additional VRM models are intentionally not part of this release; they can be added as a separate content update.
