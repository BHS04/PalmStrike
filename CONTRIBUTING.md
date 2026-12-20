# Contributing to PalmStrike

Thanks for helping improve PalmStrike. Keep contributions focused on the camera-first gesture game and its low-resource browser experience.

## Before opening a pull request

1. Read AGENTS.md and the relevant documents in docs/.
2. Search for an existing implementation before adding a new module or dependency.
3. Describe the player-visible problem and the smallest complete solution.
4. Keep local Node and Cloudflare Worker behavior aligned when changing authoritative simulation.
5. Update documentation when changing controls, environment variables, networking, permissions, or data formats.

## Development setup

~~~bash
bun install --frozen-lockfile
cp .env.example .env.local
bun run dev
~~~

See README.md and docs/DEVELOPMENT.md for local multiplayer and hosted Worker configuration.

## Quality checks

Run the same checks used by the repository quality workflow:

~~~bash
bun run lint
node --check cloudflare/worker.js
bun run build
bun run check:bundle
~~~

For server changes, build and start the production server locally, then check /api/health and the application page. Hardware permission prompts, real camera behavior, and multi-device voice must be tested on actual browsers/devices; a successful build is not a substitute.

## Pull request expectations

- Use a clear title describing the change.
- Explain the observed problem, root cause, and behavior after the fix.
- Include screenshots or a short recording for visible UI changes when useful.
- List the exact commands run and their results.
- State manual checks that were not performed.
- Call out schema, Worker binding, secret, and deployment changes explicitly.
- Do not include credentials, real player tokens, private audio, or unrelated generated files.

Prefer small, reviewable pull requests. Do not push directly to main or merge/deploy without maintainer approval.
