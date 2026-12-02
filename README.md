# Hop

An AI companion with a voice, a face, and a personality. Not a chat window with a microphone attached.

> **Status: Stage 0 — foundation.** The app shell, build pipeline, tests, and packaging configuration exist. Voice, the animated character, research, and updates land in the next stages. Nothing here can talk yet.

## Stack

| Layer | Technology |
| --- | --- |
| Interface | React 19 + TypeScript + Vite |
| Linux desktop | Electron |
| Android | Capacitor |
| Future Windows | Same Electron shell, manifest-ready update channel |
| Tests | Vitest |

One renderer, two shells. The Web Audio API gives Hop precise PCM streaming, playback scheduling, and instant interruption — the most important part of the product.

## Requirements

- Node.js 24+
- npm 11+
- Linux desktop packaging: FUSE 2 for running the AppImage
- Android builds: JDK 21 and Android SDK (installed in Stage 7)

## Development

```bash
npm install
npm run dev        # Vite + Electron, with reload on main-process changes
npm run dev:web    # Browser-only UI preview
```

## Checks and builds

```bash
npm run typecheck  # Renderer and Electron TypeScript
npm test           # Unit tests
npm run build      # Production renderer + Electron entry points
npm run package:linux  # Build an AppImage into release/
```

## Project layout

```text
electron/           Electron main process and sandboxed preload bridge
scripts/            Dev launcher and Electron build script
src/                React renderer
  lib/              Framework-free logic (version comparison, later audio/updates)
  styles/           Design tokens and app styles
.github/workflows/  Continuous integration (release automation in a later stage)
```

## Principles

- **Character first.** Hop is a presence, not a form. The UI is built around the character.
- **The key never reaches the renderer.** Gemini credentials live in native secure storage and are exchanged for short-lived ephemeral tokens.
- **No invented facts.** Search answers only cite sources that came back from grounding metadata.
- **Honest updates.** Downloads are size- and SHA-256-verified. Android always requires the system install confirmation.
- **No telemetry.** Transcripts stay on device, are capped, and can be disabled or cleared.

## Roadmap

- [x] Stage 0 — Foundation: repository, Electron + Vite + React shell, CI, tests, AppImage packaging
- [ ] Stage 1 — Character and cinematic shell
- [ ] Stage 2 — Real-time Gemini Live voice with interruption
- [ ] Stage 3 — Personality, reactions, and autonomous speech
- [ ] Stage 4 — Web research with real sources
- [ ] Stage 5 — Settings, secure credentials, history, first run
- [ ] Stage 6 — Cloud updates and rollback
- [ ] Stage 7 — Android build and native plugins
- [ ] Stage 8 — Release automation, signed artifacts, docs
- [ ] Stage 9 — Full QA pass

## License

All rights reserved. This repository is not licensed for redistribution.
