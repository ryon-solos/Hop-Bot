# Hop

An AI companion with a voice, a face, and a personality. Not a chat window with a microphone attached.

> **Status: Stage 8 — release automation.** Every product stage through updates and Android is built and tested. This pass finished the documentation, added the missing failure-path handling in the live session, and turned the release pipeline into something verifiable end to end.

## What Hop does

- **Talks.** Streams a real Gemini Live conversation, interrupts itself the moment you speak, and recovers the session after a dropped socket.
- **Looks like someone.** A character-first cinematic stage with parallax, ambient lighting, eyes that follow your cursor, and a state machine for listening, thinking, researching, speaking, interrupted and offline.
- **Has a personality, and a sharp tongue.** A written character prompt with a specific, affectionate roast for whatever you hand it, emoji reactions delivered through a silent tool call, and occasional idle thoughts after a quiet stretch.
- **Sees you.** A bottom-right camera toggle streams one frame a second to Hop so it can roast your shirt, your mug or the state of your desk. Frames are only held in memory, never recorded, and stop the moment you switch the camera off.
- **Checks its facts.** Gemini's Google Search grounding feeds a sources tray; Hop only ever cites the URLs grounding actually returned.
- **Remembers lightly.** The last 80 turns stay on the device, can be turned off, and can be cleared from Settings.
- **Updates honestly.** Downloads are size- and SHA-256-verified before anything runs, and a failed AppImage update rolls itself back.

## Stack

| Layer | Technology |
| --- | --- |
| Interface | React 19 + TypeScript + Vite |
| Linux desktop | Electron 45 |
| Android | Capacitor 9 |
| Tests | Vitest + a Playwright visual check |
| CI | GitHub Actions (`ci.yml`, `release.yml`) |

One renderer, two shells. The Web Audio API gives Hop precise PCM streaming, playback scheduling, and instant interruption — the most important part of the product.

## Requirements

- Node.js 24+ (see `.nvmrc`) and npm 11+
- Linux desktop: FUSE 2 to run the AppImage
- Android builds: JDK 21 and the Android SDK

## Install

Releases are published at [github.com/ryon-solos/Hop-Bot/releases](https://github.com/ryon-solos/Hop-Bot/releases).

**Linux (AppImage)** — download `Hop-<version>-x86_64.AppImage`, then:

```bash
chmod +x Hop-*.AppImage
./Hop-*.AppImage
```

**Debian / Ubuntu** — install the `.deb`; it registers Hop in the desktop menu:

```bash
sudo apt install ./Hop-*.deb
```

From v0.1.3 on, **Settings → Updates** downloads and installs new releases in place; Ubuntu asks for your password once per update.

**Android** — download the `.apk` and open it. Android always asks for the install confirmation; Hop never installs silently.

Each release ships `update-manifest.json` and `SHA256SUMS`. To check a download by hand:

```bash
sha256sum -c SHA256SUMS
```

## Configure

Hop needs a Gemini API key with Live API access. The key is entered in **Settings → Voice** and lives only in the native shell:

| Shell | Storage |
| --- | --- |
| Electron | `safeStorage`-encrypted file in `userData`, owner-only permissions, plaintext fallback flagged as insecure |
| Android | AES-GCM key held in the Android Keystore |
| Dev server | `GEMINI_API_KEY` in `.env.local`, proxied by Vite |

The renderer never sees the long-lived key. It asks the native shell for a single-use, 30-minute Live token (2-minute window to start the session) and opens the WebSocket with that.

Hop speaks through `gemini-3.8-live`, which Google offers on the free tier. To try another Live model, build with `VITE_LIVE_MODEL=models/<model>`. Google Search grounding is rejected on plans that do not include it, so Hop reconnects without web search and says so instead of failing the conversation. A "quota exceeded" close after that means the key's per-minute limit was reached, not that billing was enabled.

## Controls

| Key | Action |
| --- | --- |
| `M` | Mute or unmute the microphone |
| `F` | Toggle fullscreen |
| `Esc` | Close settings or leave fullscreen |
| `Ctrl+Shift+D` | Toggle the debug panel (development only) |

## Development

```bash
npm install
npm run dev        # Vite + Electron, reloads on main-process changes
npm run dev:web    # Browser-only UI preview (add ?mock=1 to drive the stage without a key)
```

## Checks and builds

```bash
npm run typecheck      # Renderer and Electron TypeScript
npm test               # Unit tests
npm run test:visual    # Playwright pass over the real UI (needs Chrome)
npm run build          # Production renderer + Electron entry points
npm run package:linux  # Build an AppImage into release/
npm run cap:sync       # Copy the renderer into the Android project
```

## How a session works

1. The renderer asks the shell for a token, then connects to Gemini's `BidiGenerateContentConstrained` socket.
2. Setup declares the model, voice, personality prompt, `googleSearch`, and the `hop_signal` tool.
3. Microphone PCM goes up as base64; 24 kHz PCM chunks come back and are scheduled on the Web Audio clock.
4. A `interrupted` frame flushes the queue instantly, which is what makes barge-in feel immediate.
5. Session resumption handles and a two-attempt reconnect keep a long conversation alive across a `goAway` or a dropped socket.
6. A failure now releases the microphone and socket immediately, so Start always works again and the mic never lingers.

## Security and privacy

- The renderer runs sandboxed with `contextIsolation`, no Node integration, and a production CSP that only allows Gemini's API and socket origins.
- Electron grants audio capture only to the app's own origin and opens external links in the system browser.
- No telemetry. Transcripts stay on device, are capped at 80 turns, and can be disabled or cleared.
- Update artifacts must match the manifest's size and SHA-256 before the installer touches them; a newly installed AppImage has 45 seconds to report a healthy window or the previous build is restored.

## Project layout

```text
android/            Capacitor Android app and native plugins
  app/src/main/java/com/ryonsolos/hop/
                    Credential and updater plugins
electron/           Electron main, updater, credential store, preload bridge
scripts/            Dev launcher, Electron build, manifest generator, visual check
shared/             Token broker, update manifest logic, cross-shell types
src/
  audio/            Mic capture, PCM conversion, scheduled playback
  character/        States, reaction metadata, character assets
  components/       Stage, dialogue, dock, settings, onboarding, updates
  hooks/            Session, credentials, updater, reactions, chrome
  live/             Live client, transport, protocol, token, grounding, idle
  personality/      hop.md — the system prompt
  settings/         Settings and history persistence
  styles/           Design tokens and app styles
build/              Packaging resources
.github/workflows/  CI and release automation
```

## Releasing

1. Bump `version` in `package.json`.
2. Tag `v<version>` and push the tag — the tag must match `package.json` or the workflow fails.
3. `release.yml` builds the AppImage, the deb and the APK, writes `update-manifest.json` with per-platform SHA-256 hashes, writes `SHA256SUMS`, and publishes everything as a GitHub release.

Android releases are signed when these repository secrets exist; otherwise CI publishes an unsigned debug APK that is deliberately left out of the update manifest:

| Secret | Purpose |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64 of the release keystore |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

Set `RELEASE_NOTES` as a repository variable to include notes in the manifest and the release.

## Roadmap

- [x] Stage 0 — Foundation: repository, Electron + Vite + React shell, CI, tests, AppImage packaging
- [x] Stage 1 — Character and cinematic shell
- [x] Stage 2 — Real-time Gemini Live voice with interruption, resumption, and reconnect
- [x] Stage 3 — Personality, reactions, and autonomous speech
- [x] Stage 4 — Web research with real sources
- [x] Stage 5 — Settings, secure credentials, history, first run
- [x] Stage 6 — Cloud updates and rollback
- [x] Stage 7 — Android build and native plugins
- [x] Stage 8 — Release automation, verifiable artifacts, docs
- [ ] Stage 9 — Full QA pass: typecheck, unit tests, and the production build run in CI today; the remaining work is a device matrix pass on real Linux and Android hardware

## License

All rights reserved. This repository is not licensed for redistribution.
