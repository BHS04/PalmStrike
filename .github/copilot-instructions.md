# GitHub Copilot instructions

Read the repository root AGENTS.md before suggesting or making changes. Treat it as the authoritative project guidance.

For system boundaries and data flow, read docs/ARCHITECTURE.md. Read the relevant feature guide before editing combat physics, voice chat, or media permissions.

Keep changes focused, preserve the camera/gesture-first design and CPU-friendly performance goals, keep the local Node and Cloudflare Worker simulations aligned, and never expose secrets in browser code or VITE_ variables. Do not merge or deploy unless explicitly requested.
