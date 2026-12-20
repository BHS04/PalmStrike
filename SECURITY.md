# Security policy

## Reporting a vulnerability

Please do not publish credentials, bearer tokens, private room tokens, personal data, or an exploitable vulnerability in a public issue.

Use GitHub's private vulnerability reporting for this repository when it is enabled (Repository → Security → Report a vulnerability). If that option is unavailable, contact the repository owner privately through GitHub and include a concise description and reproduction steps.

## Sensitive areas

Treat the following as security-sensitive:

- Cloudflare Worker secrets and Realtime SFU credentials.
- Room voice tokens and publisher/subscriber session identifiers.
- WebSocket message validation, room membership, team/spectator authorization, and rate limits.
- Durable Object persistence and room cleanup.
- Browser-visible environment variables and build artifacts.

Do not include secret values, raw credentials, private SDP/token payloads, or real user audio in bug reports or logs.

## Supported versions

Security fixes should target the current development branch and be coordinated with the maintainer before a production release.
