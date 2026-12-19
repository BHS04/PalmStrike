# PalmStrike Room Voice Chat

Voice chat is optional, open-mic audio for fighters in an authoritative room. It does not record, transcribe, inspect, or filter what players say. Players control their own microphone with **Join Voice**, **Mute/Unmute**, and **Leave**.

## Media architecture

- The browser requests microphone permission only after the player presses **Join Voice**.
- Each fighter publishes one audio-only track to Cloudflare Realtime SFU.
- Each fighter receives the other active voice publications through a separate SFU subscription session.
- The browser never creates a peer-to-peer connection to another player. Voice media is routed through Cloudflare Realtime SFU; opponents do not receive one another's ICE candidates or direct network addresses.
- Combat movement and game state remain on the existing authoritative room WebSocket. Microphone media does not travel through that socket.
- Only connected fighters in the same room can publish or subscribe. Spectators cannot publish voice.

## Release-time Cloudflare setup

Create a Cloudflare **Realtime SFU** application in the PalmStrike account. Keep its App ID and App Secret private. Configure these Worker secrets when the voice feature is approved for deployment:

- `REALTIME_SFU_APP_ID` — the Realtime SFU application's ID.
- `REALTIME_SFU_BEARER_TOKEN` — the Realtime SFU application's App Secret.

The secret is read only by the Worker. It is never placed in browser bundles or sent to players.

Cloudflare's Realtime SFU connection API uses `https://rtc.live.cloudflare.com/v1/apps/{appId}`; the Worker creates publisher and subscriber sessions and performs the track publication/subscription and renegotiation calls.

## Expected experience

1. A player joins a server room and starts or joins the match.
2. They press **Join Voice**. The browser asks for microphone permission.
3. Other fighters who have joined voice become audible as their publications are discovered.
4. **Mute** disables the local microphone track. **Unmute** restores it. **Leave** stops the microphone, closes both media connections, and removes the player's voice publication from room discovery.

Audio is not saved by PalmStrike. Voice activity does not affect match results or leaderboard records.

## Not yet released

This feature branch is not merged or deployed. Production will continue to use the currently deployed version until the release is explicitly approved and the Realtime SFU credentials are configured.
