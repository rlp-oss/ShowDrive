# ShowDrive

**All-in-One Dual-Deck DJ Booth, Live Karaoke Venue Console, External DAW Bridge, OBS Studio Broadcast Production, Crowd Game Shows & Live Engineer Contracting Studio — Web + Native Desktop (Windows & macOS)**

[![Version](https://img.shields.io/badge/Version-1.0.0-06B6D4)](./package.json)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2B-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Electron](https://img.shields.io/badge/Electron-Desktop_App-47848F?logo=electron&logoColor=white)](./ELECTRON_SETUP.md)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Managed_or_Local-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

**ShowDrive** ([showdrive.ca](https://showdrive.ca)) is a full-stack live entertainment operating system built for working DJs, karaoke hosts (KJs), audio/video engineers, and hospitality venues. One unified booth powers beat-matched dual-deck DJ mixing with 5-stem AI isolation and room acoustic tuning, zero-download mobile karaoke queues, interactive crowd game shows, an integrated multi-angle recording studio & mini-DAW, a native **External DAW Bridge** with automatic local driver installation, **OBS Studio WebSocket v5** multi-cam broadcast control, **Per-Engineer Live Contracting** with scrolling Singer App rate cards & two-party digital agreements, **Stripe Connect Express** escrow payouts, and a cloud-synced **Electron Desktop App** with automatic offline fallback.

---

## Table of Contents

- [Desktop App (Windows `.exe` & macOS `.dmg`)](#desktop-app-windows-exe--macos-dmg)
- [Extra Earning Potential & Live Engineer Contracting](#extra-earning-potential--live-engineer-contracting)
- [External DAW Bridge & Automatic Local Booth Installer](#external-daw-bridge--automatic-local-booth-installer)
- [OBS Studio Connectivity (WebSocket v5 Pro Video Production)](#obs-studio-connectivity-websocket-v5-pro-video-production)
- [14-Day Free Trial & Pay-Per-Use Cost Metering](#14-day-free-trial--pay-per-use-cost-metering)
- [Core Features](#core-features)
- [Booth UX & Multi-Screen Workflow](#booth-ux--multi-screen-workflow)
- [Tech Stack & Architecture](#tech-stack--architecture)
- [Project Structure](#project-structure)
- [Getting Started (Local Development)](#getting-started-local-development)
- [Environment Variables](#environment-variables)
- [Production Build & Deployment (Canner)](#production-build--deployment-canner)
- [API & WebSocket Overview](#api--websocket-overview)
- [Contractor Payouts & Canadian Compliance](#contractor-payouts--canadian-compliance)
- [Music Licensing & Trademarks](#music-licensing--trademarks)

---

## Desktop App (Windows `.exe` & macOS `.dmg`)

ShowDrive ships with a production-ready **Electron** desktop wrapper (`electron/main.cjs`, `electron/preload.cjs`, `electron-builder.yml`, and custom multi-resolution icons in `electron/assets/`). See [`ELECTRON_SETUP.md`](./ELECTRON_SETUP.md) for full packaging instructions.

- **Cloud-Synced by Default (`https://showdrive.ca`)**: Host logins, subscriptions, venues, Stripe Connect payouts, and guest QR rooms stay synced automatically between web and desktop—with zero `.env` configuration required on host PCs.
- **System-Browser Google Sign-In Handoff**: Clicking **Sign in with Google** inside ShowDrive Desktop opens `showdrive.ca` in your standard system browser (Chrome/Edge/Safari), completes Google OAuth cleanly, and hands the verified token back to the desktop app via a one-time CSRF-checked `127.0.0.1` callback.
- **Automatic Multi-Monitor Stage Popouts**: Popping out **Stage Display** or **Video Output** automatically detects connected secondary TVs/projectors and positions the output window on the secondary screen with `backgroundThrottle: false`.
- **Automatic Offline Local Fallback**: If a venue has no internet at launch (or `SHOWDRIVE_MODE=local` is set in `%APPDATA%\ShowDrive\.env`), ShowDrive automatically boots its embedded local Express/WebSocket server on port `3000` and saves local show data in the OS user-data directory.

---

## Extra Earning Potential & Live Engineer Contracting

ShowDrive is engineered to help hosts, audio engineers, and venues **earn more from the gear and rooms they already run**—not just manage a song queue:

- **Set Your Own Rates & Flip "Go Live for Contracting"**: Every engineer sets their own custom rates across **Single Song (6m)**, **Live Jam Set (15m)**, **Half Live Show (30m)**, and **Full Live Show (60m)** tiers (Audio-Only and Audio+Video), turnaround days, promo message, optional **Venue / House Location Share (0%–35%)**, and custom studio terms. The moment you toggle **Go Live for Contracting**, a compact scrolling promo banner broadcasts across the top of every connected **Singer App** with a pinned **Pricing →** button opening *your* live rate card.
- **Two-Party Digital Recording Services Agreements**: Every booking generates a SHA-256-hashed **Recording Services Agreement** populated with your live pricing, turnaround schedule, and custom clauses. Performers/bands retain 100% copyright ownership and sign electronically on submission; you review and click **Countersign Agreement** in the booth to execute it (`fully_executed`), with downloadable `.txt` copies for both parties.
- **Turn Off-Peak Nights & Sunday Jams into Paid Recording Sessions**: Run **Sunday Original Sessions** and live band/vocalist capture nights right from your booth. Local artists book timed slots, clear automated copyright screening before stepping on stage, and receive mixed board audio synced to multi-angle phone or OBS Studio stage video.
- **Escrow-Protected Stripe Connect Express Payouts & CRA T2125 Exports**: Artist payments stay safely in escrow during copyright screening and live capture (with 2-stage deposit + post-delivery balance forfeiture protection). Upon master delivery, **100% of your Engineering Fee** (and any configured Venue Share) transfers directly via Stripe Connect Express, with one-click **CRA Form T2125** CSV tax exports.
- **Upsell Venues with Commercial Crowd Game Shows & Prize Leagues**: Commercial venues unlock **Fact-Checked Crowd Trivia**, **Singer Bingo Jackpots**, **Fortune Prize Wheel**, **3-Round Vocal Championships**, **Live Audience Polls**, and **Monthly Points Leaderboards** with drink/food promo redemption receipts.

---

## External DAW Bridge & Automatic Local Booth Installer

Already have a finely tuned vocal chain, plugins, or recording template in your favorite studio DAW? ShowDrive's **External DAW Bridge** links directly to **Ableton Live, Logic Pro, Pro Tools, REAPER, Studio One, FL Studio, Cubase / Nuendo**, or any custom DAW:

1. **One-Run Automatic Local Booth Installer (Included on All Plans & 14-Day Trial)**: ShowDrive's guided local installer creates your **`Documents/ShowDrive`** workspace (`Recordings`, `Stems`, `DAW-Masters`, `Local-Vault`) and installs the required virtual MIDI and audio loopback drivers (**`loopMIDI` + `VB-Cable`** on Windows; **`IAC MIDI` + `BlackHole 2ch`** on macOS).
2. **Real-Time Local Bridge Status Indicators**: The booth header, DAW Bridge toolbar, and Local Media Vault display live local bridge connectivity with instant setup instructions.
3. **Web MIDI Transport & Virtual Audio Loopback Capture**: Control your external DAW's **Record, Play, Stop, and Rewind** from ShowDrive over MMC (SysEx), MIDI Clock, or Custom MIDI Learn CC, and capture stereo loopback returns with real-time VU metering.
4. **One-Drop External DAW Master Re-Import**: Drop your finished stereo WAV master back into ShowDrive to auto-align with stage video, tag the track with a **`DAW MASTER`** pill across libraries and crates, and release your Stripe Connect escrow payout.

---

## OBS Studio Connectivity (WebSocket v5 Pro Video Production)

Built-in **OBS Studio 28+ WebSocket v5** integration—zero external plugins required:

- **Direct WebSocket v5 Connection & Live Tally**: Connect locally (`ws://127.0.0.1:4455`) or over studio LAN with SHA-256 salted challenge-response authentication, live OBS version/scene discovery, and real-time `ON AIR` / `REC LIVE` tally indicators in the ShowDrive booth toolbar.
- **Remote Multi-Cam Switching & Broadcast Transport**: Switch OBS Program Scenes in one click, start/stop/pause multi-cam OBS recording, go live to YouTube/Twitch/Facebook via RTMP, toggle OBS Virtual Camera, and trigger **Save Instant Replay** highlight clips without leaving ShowDrive.
- **ShowDrive → OBS Auto-Scene Switching**: Map OBS scenes to **Karaoke Stage**, **DJ Intermission**, **Game Show**, and **Band Recording** so ShowDrive automatically transitions camera angles as your night progresses.
- **Synchronized OBS + DAW Multi-Cam Video Recording**: Enable **Sync OBS Recording with DAW Capture** so pressing **REC / STOP** in ShowDrive's Recording Studio rolls and stops multi-cam OBS video capture in lockstep with multi-track DAW audio.
- **1920×1080 OBS Browser Source Overlays**: One-click copyable Browser Source URLs for Stage Lyrics & Now Playing, Game Show & Leaderboards, and Singer Queue & Room Join QR feeds.

---

## 14-Day Free Trial & Pay-Per-Use Cost Metering

- **Zero-Cost Features Stay Unlocked for All 14 Days**: Dual-Deck DJ & Karaoke mixing, Beat Grid, 5-Stem AI local separation, Local Media Vault, Multi-Display Stage Routing + Identify Screens, OBS Studio WebSocket v5, and automatic `Documents/ShowDrive` + MIDI/VB-Cable local drivers remain unlocked throughout your 2-week trial.
- **Transparent Metering + Pay-Per-Use Top-Ups**: Metered API/cloud tools (YouTube URL imports, YouTube searches, AI Trivia generation, AI Copyright Scans, Song & Video Recording exports, and AI Support) include free trial starter allowances, with optional **Pay-Per-Use** top-up packs via Stripe Checkout or **50% off Month 1**.

---

## Core Features

### Dual-Deck DJ Booth
- **Flexible Dual-Deck Mixing**: Load any local track, karaoke file, saved stem pack, or YouTube stream onto Deck A or Deck B with crossfader, auto-fade presets, pitch/BPM sync, pulsing **Beat Grid**, instant loop presets, **Set Cue / Cue** transport, and active-deck safeguards.
- **5-Stem AI Audio Isolation**: Isolate or mute **Vocals, Drums, Bass, Guitar, and Keys** in real time using in-browser Web Audio + ONNX/Demucs neural separation, with persistent IndexedDB Saved Stems Vault caching.
- **Frequency Analyzer & Room Acoustic Tuning**: Real-time booth spectrum analyzer with automated room acoustic tuning EQ from your booth microphone, paired with universal room loudness normalization and `-2 dB` brickwall peak limiting.
- **Hardware MIDI, Auto-Mix & Soundboard**: Class-compliant USB MIDI controller mapping via the Web MIDI API, expandable folder tree & crate management, 8 customizable live FX pads, and microphone talkover ducking.

### Live Karaoke Venue & Queue Management
- **Zero-Download Mobile Guest Joining via Room Code**: Guests scan the venue QR code or enter a Room Code directly on `showdrive.ca` to browse songs, import personal YouTube karaoke playlists, submit requests, rate performances (1–10 stars), and climb the venue leaderboard.
- **Real-Time Rotation Queue**: Instant WebSocket-synced singer rotation with reorder controls, singer status (`On Deck`, `Paused`, `Calling Singer`), key-shift indicators, and Karaoke ↔ Auto-DJ crossfade transitions.
- **Walk-Up Booth Kiosk & Multi-Screen Stage Displays**: Dedicated kiosk check-in mode plus 1–6 independent pop-out HDMI/TV stage displays for synchronized lyrics/video, upcoming singer tickers, live happy-hour promos, and crowd scoreboards.

### Interactive Crowd Game Shows & Trivia *(Commercial Business Plan)*
- **Fact-Checked Topic Game Show Engine**: Generate randomized, search-grounded trivia packs on any crowd topic with configurable question count, difficulty, and era focus.
- **Full Venue Game Library**: Live Trivia Battles with speed combos, **Singer Fortune Wheel**, **3-Round Vocal Championship**, **Singer Bingo Jackpot**, and real-time audience polls—with split-monitor TV routing.

### Integrated Recording Studio & Internal Mini-DAW / Video Studio *(Pro DJ/KJ & Commercial Plans)*
- **Multi-Angle Phone Video Sync**: Performers record stage video in the Singer App while ShowDrive (or your bridged External DAW) captures board audio; takes upload into the **Internal Mini-DAW & Video Studio** for lip-sync alignment, live Video FX, host review, and cloud delivery.
- **Sunday Original Sessions & Copyright Screening**: Artists submit original WAV tracks, lyrics, and ownership proof ahead of time with automated copyright screening, event slot scheduling, and turnover buffers.
- **Live Band Capture & Multi-Input Jam Patchbay**: Patch multiple microphones, USB audio interfaces, webcams, and hardware output buses, stack per-channel or master Audio Plug-Ins, and enforce automatic package recording time limits.

### Media Vault & Bring-Your-Own-Media (BYOM)
- **Large Local Library Indexing (50,000–250,000+ Tracks)**: Mount and index local folders via the File System Access API (`ZIP/CDG+MP3`, `MP3`, `MP4`, `MKV`, `WAV`, `FLAC`, `M4A`, `WEBM`) with IndexedDB caching and drag-and-drop playlist organization.
- **Host-Only Read-Only Google Drive Vaults**: Optional read-only Google Drive folder scanning during Host onboarding and booth settings.
- **YouTube Search & Playlist Import**: Stream official YouTube IFrame Player embeds and parse playlist URLs directly into host decks, queues, or saved playlists.

---

## Booth UX & Multi-Screen Workflow

- **Single Persistent Quick-Search (`Local | YouTube`) + 1-Click Saved Playlists**: Cue tracks to Deck A, Deck B, or the Karaoke Queue from one unified top Quick-Search bar with an inline `Local | YouTube` toggle and a 1-click **Saved Playlists** dropdown.
- **Color-Coded Track Status Pills (`5-STEM` / `DAW MASTER` / `LOCAL`)**: Instantly distinguish raw local files, cached 5-stem AI splits, and re-imported External DAW masters under dim booth lighting.
- **One-Click "Identify Screens" Multi-Display Check**: Flash large **`Screen 1`**, **`Screen 2`**, etc. overlay badges (with assigned role and output name) across every connected monitor/TV for 5 seconds.
- **Progressive Mode Disclosure & Collapse-by-Default Setup & Admin**: Switching between `DJ`, `Karaoke`, `Both`, and `Recording Studio` hides irrelevant panels mid-show while keeping Setup & Admin tools tucked safely out of the way.

---

## Tech Stack & Architecture

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8 (Rolldown code-splitting, ~450 kB entry chunk), Tailwind CSS v4, Lucide Icons, Motion |
| **Desktop Wrapper** | Electron (`electron/main.cjs`, `electron/preload.cjs`), `electron-builder` (NSIS `.exe`, macOS `.dmg`, Linux `.AppImage`) |
| **Backend** | Node.js 20+, Express 4, `ws` WebSocket Server, `esbuild` production bundling (`dist/server.mjs`), atomic file writes + async lock queuing |
| **Audio, Video & AI** | Web Audio API, Web MIDI API (Controller + External DAW MMC/Clock Bridge), `demucs-web`, `onnxruntime-web`, `@google/genai` |
| **Database & Storage** | PostgreSQL (`pg`) with automatic schema creation; local disk JSON fallback (`DATA_DIR`); browser IndexedDB caching (Media Vault & Saved Stems Vault) |
| **Auth & Security** | Node `scrypt` password hashing, AES-256-GCM encrypted profiles, JWT (`HttpOnly; Secure; SameSite=None; Partitioned` cookies + Bearer headers), host-auth mutation/WS gating, server-verified slider-puzzle CAPTCHA, Google Identity Services OAuth2 + Electron system-browser handoff |
| **Billing & Payouts** | Stripe Checkout, Stripe Connect Express Escrow Payouts (Host + Venue shares), Stripe Webhooks, Stripe Customer Portal (CAD pricing) |
| **Testing** | Node native test runner (`npm test` via `tsx --test`, 24 unit tests covering permissions, pricing splits, HTML escaping, storage migration, schedule/roster helpers, and formatters) |

---

## Project Structure

```text
.
├── server.ts                    # Express REST API, WebSocket hub, Vite dev/prod static host
├── index.html                   # App entry HTML, favicon, OpenGraph/Twitter & Schema.org JSON-LD SEO
├── vite.config.ts               # Vite 8 + React + Tailwind v4 + Rolldown code-splitting config
├── electron-builder.yml         # Windows NSIS (.exe), macOS (.dmg), Linux (.AppImage) packaging config
├── electron/
│   ├── main.cjs                 # Cloud-connected Electron shell, Google OAuth loopback, multi-monitor & offline fallback
│   ├── preload.cjs              # Sandboxed contextBridge exposing window.__SHOWDRIVE_DESKTOP__
│   └── assets/                  # Multi-resolution Windows icon.ico (16px–256px) & 512×512 icon.png
├── DEPLOY_CANNER.md             # Step-by-step Canner (canner.ca) deployment guide
├── ELECTRON_SETUP.md            # Step-by-step Windows/macOS Electron build guide
├── .env.example                 # Documented environment variable template (no secrets)
├── public/                      # Logos, favicons, robots.txt, sitemap.xml, site.webmanifest
└── src/
    ├── main.tsx                 # SPA bootstrap + desktop Google OAuth handoff route detection
    ├── App.tsx                  # Root SPA shell, auth hydration, WebSocket sync, lazy-loaded views/modals
    ├── components/              # Modular UI consoles (Dual-Deck DJ/Karaoke, Recording Studio & Mini-DAW,
    │                            # External DAW Bridge, OBS Panel, Engineer Payouts, Game Shows, Media Vault,
    │                            # Stage Display, Booth Kiosk, Guest Mobile Console, DesktopGoogleAuthBridge)
    ├── data/                    # Subscription/trial catalogs, licensing guides, karaoke & trivia packs
    ├── hooks/                   # Custom React hooks (SEO metadata, PWA install, streaming playback)
    ├── services/                # Client storage API & IndexedDB asset caching
    ├── types/                   # Shared TypeScript interfaces for rooms, decks, tracks, agreements, users
    ├── utils/
    │   ├── core/                # apiHelper, authPermissions, brandMigration, escapeHtml, formatters, windowRouter + unit tests
    │   ├── audio/               # audio, beatGridAndRoomEq, dualDeckHelpers, aiStem*, stem*, volumeNormalization, wavEncoder, showdriveSfx
    │   ├── storage/             # googleDriveScanner, localFolderStorage, localMediaVaultDb, offlineResilienceDb, sharedLocalMediaRegistry
    │   └── integrations/        # externalDawBridge, jamPatchbayEngine, keyboardShortcutEngine, localBridgeStatus,
    │                            # midiControllerEngine, obsBridgeEngine, recordingPricing (+ tests), singerMigrationEngine,
    │                            # videoOutputRouter, webcamEngine
    └── server/
        ├── ai/                  # geminiClient, copyrightScanner, gameShowEngine, helpGuideAgent, troubleshooterAgent
        ├── core/                # authSecurity, emailService, hostRosterUtils, legalPages, postgresStore, scheduleUtils
        ├── media/               # streamingMusicParser, youtubeParser
        ├── payments/            # stripeService, stripeConnectService
        └── routes/              # recordingSessionsRouter
```

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js** `>= 20.0.0` (with `npm`)
- Optional: **PostgreSQL** (if `DATABASE_URL` is omitted, ShowDrive stores dev state in local JSON files under `DATA_DIR`)

### 1. Clone & Install
```bash
git clone <your-github-repo-url>
cd <your-repo-folder>
npm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
No external credentials are required for basic local development—the server generates a local runtime JWT secret and persists dev state to disk.

### 3. Start the Development Server
```bash
npm run dev
```
The full-stack server (Express API + WebSockets + Vite dev middleware) starts on **`http://localhost:3000`**.

### Available Scripts
| Script | Description |
| --- | --- |
| `npm run dev` | Starts Express + WebSocket server with Vite dev middleware on port `3000` |
| `npm run build` | Builds the Vite frontend (`dist/`) and bundles `server.ts` into `dist/server.mjs` |
| `npm start` | Runs the compiled production server (`NODE_ENV=production node dist/server.mjs`) |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm test` | Runs all 24 unit tests (`tsx --test "src/utils/**/*.test.ts"`) |
| `npm run clean` | Removes build output (`dist/`) |
| `npm run electron:dev` | Builds and launches the Electron desktop app locally (requires `electron` installed on your PC) |
| `npm run electron:build:win` | Builds the Windows NSIS installer (`release/ShowDrive Setup 1.0.0.exe`) |
| `npm run electron:build:mac` | Builds the macOS DMG installer (`release/ShowDrive-1.0.0.dmg`, run on macOS) |

---

## Environment Variables

Define all secrets in your hosting provider's environment settings (never commit `.env` to Git):

### Core Server, Security & Database
| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | Auto/Optional | HTTP/WebSocket port (defaults to `3000`) |
| `NODE_ENV` | Production | Set to `production` in deployed environments |
| `APP_URL` | Production | Canonical public app URL (e.g., `https://showdrive.ca`) |
| `JWT_SECRET` | Production | Strong random string used to sign session JWTs |
| `STORAGE_ENCRYPTION_SECRET` | Production | Separate strong random string for AES-256-GCM profile encryption at rest |
| `MASTER_ADMIN_EMAILS` | Production | Comma-separated allowlist of Master Admin emails (e.g., `owner@showdrive.ca,admin@showdrive.ca`) |
| `DATABASE_URL` | Recommended | PostgreSQL connection string (auto-creates all tables on boot) |
| `DATABASE_SSL` | Optional | Set `true` / `false` to override default PostgreSQL SSL detection |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | Optional | Set `false` only if your managed Postgres uses a self-signed certificate (defaults to verified TLS) |
| `DATA_DIR` | Optional | Directory for local JSON/media persistence when PostgreSQL is not configured |

### AI, Media & Google Integrations
| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI Features | Server-side Gemini API key powering Fact-Checked Trivia, Copyright Scanner, Help Guide, and Troubleshooter |
| `YOUTUBE_API_KEY` | For YT Search | Server-side YouTube Data API v3 key for built-in Host Karaoke & Music Search |
| `VITE_GOOGLE_OAUTH_CLIENT_ID` | For Google Sign-In | Public Google Cloud OAuth 2.0 Web Client ID (`*.apps.googleusercontent.com`)—never paste a Client Secret (`GOCSPX-...`) |
| `VITE_GOOGLE_DRIVE_API_KEY` | Optional | Public Google API key for scanning link-shared Google Drive folders |

### Transactional Email (SMTP)
| Variable | Required | Description |
| --- | --- | --- |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | For Email | Outbound SMTP server settings (e.g., port `465` with `SMTP_SECURE=true`) |
| `SMTP_USER`, `SMTP_PASS` | For Email | Default SMTP credentials (optional per-mailbox passwords: `SMTP_PASS_CONTACT`, `SMTP_PASS_SALES`, `SMTP_PASS_PRIVACY`, `SMTP_PASS_ADMIN`) |
| `EMAIL_CONTACT`, `EMAIL_SALES`, `EMAIL_PRIVACY`, `EMAIL_ADMIN` | Optional | Override default `@showdrive.ca` sender addresses |

### Stripe Billing & Connect Express Payouts (CAD)
| Variable | Required | Description |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | For Live Billing/Payouts | Server-side Stripe secret key (`sk_live_...` or `sk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | For Live Billing/Payouts | Stripe webhook signing secret (`whsec_...`) for `/api/stripe/webhook` |
| `STRIPE_AUTOMATIC_TAX` | Optional | Enable Stripe Automatic Tax (`true` / `false`) for GST/HST/QST/PST |
| `STRIPE_PRICE_PARTY_PASS`, `STRIPE_PRICE_ONE_WEEK`, `STRIPE_PRICE_CREATOR`, `STRIPE_PRICE_PRO_DJ`, `STRIPE_PRICE_BUSINESS` | Optional | Stripe Price IDs for subscription/pass tiers |

### Optional Desktop (Electron) Overrides (`%APPDATA%\ShowDrive\.env`)
| Variable | Default | Description |
| --- | --- | --- |
| `SHOWDRIVE_CLOUD_URL` | `https://showdrive.ca` | Cloud server URL loaded by the Electron desktop shell |
| `SHOWDRIVE_MODE` | `cloud` | Set to `local` to force standalone offline local booth mode |

---

## Production Build & Deployment (Canner)

ShowDrive is pre-configured for **Canner (`canner.ca`)** Canadian cloud hosting with managed PostgreSQL and zero Docker setup. See [`DEPLOY_CANNER.md`](./DEPLOY_CANNER.md) for the complete deployment walkthrough.

Quick checklist for Canner / Node.js hosts:
1. **Build Command**: `npm run build`
2. **Start Command**: `npm start`
3. **Health Check Path**: `/api/health`
4. **Required Production Env Vars**: `NODE_ENV=production`, `APP_URL=https://showdrive.ca`, `JWT_SECRET`, `STORAGE_ENCRYPTION_SECRET`, `MASTER_ADMIN_EMAILS`.
5. **Google Cloud OAuth (if enabled)**: Add `https://showdrive.ca` to **Authorized JavaScript origins** in Google Cloud Console.
6. **Stripe Webhook (if enabled)**: Point your Stripe webhook endpoint to `https://showdrive.ca/api/stripe/webhook`.

---

## API & WebSocket Overview

| Area | Endpoints |
| --- | --- |
| **Health** | `GET /api/health`, `GET /healthz` |
| **Authentication** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/auth/public-config` |
| **Human Verification** | `POST /api/auth/puzzle/challenge`, `GET /api/auth/puzzle/stage/:challengeId`, `POST /api/auth/puzzle/verify` |
| **Media & Streaming** | `GET/POST /api/media/*`, `POST /api/streaming/parse-playlist`, `POST /api/streaming/populate-queue`, `GET /api/youtube/search` |
| **Recording Studio, Contracting & Payouts** | `GET /api/recording-sessions/live-offer`, `POST /api/recording-sessions/contracting/toggle-live`, `POST /api/recording-sessions/:id/countersign`, Stripe Connect Express onboarding, escrow checkout/release, and CRA T2125 CSV export routes |
| **Game Shows & Trivia** | `GET /api/trivia/questions`, `POST /api/gameshow/generate-questions` |
| **Subscriptions, Trial Metering & Pay-Per-Use** | `GET /api/subscriptions/status`, `POST /api/subscriptions/start-free-trial`, `POST /api/trial/usage/consume`, `POST /api/trial/pay-per-use/checkout`, `POST /api/trial/pay-per-use/verify`, `POST /api/stripe/create-checkout-session`, `POST /api/stripe/customer-portal`, `POST /api/stripe/webhook` |
| **Privacy & Compliance** | `GET /api/privacy/export`, `POST /api/privacy/marketing-consent`, `DELETE /api/privacy/account`, `POST /api/privacy/contact` |
| **Real-Time Sync** | WebSocket server on the same HTTP/HTTPS origin (`ws://` / `wss://`) synchronizing room state, live engineer contracting banners, singer queues, deck playback, trivia timers, polls, and sound triggers (with strict host-auth gating on host-only actions) |

---

## Contractor Payouts & Canadian Compliance

- **Authentication & Data Protection**: Salted `scrypt` password hashing, AES-256-GCM encrypted user profiles, sliding-window rate limiting on auth & puzzle routes, server-side CSRF validation on cookie-authenticated mutations, host-auth gating on mutations/WebSockets, and strict server-side secret isolation.
- **Stripe Connect Express & CRA T2125 Reporting**: Independent audio engineers onboard via Stripe Connect Express to receive automated escrow payouts upon master approval and export annual earnings ledgers formatted for **CRA Form T2125**.
- **Canadian Privacy (PIPEDA & Quebec Law 25)**: Built-in Compliance Center with self-service JSON data portability export, permanent account erasure (including automatic Stripe cancellation), and zero third-party advertising trackers.
- **CASL Anti-Spam**: Express, unchecked-by-default marketing opt-in with instant one-click unsubscribe.

---

## Music Licensing & Trademarks

- **Public Performance Licensing**: ShowDrive is a software console and does not grant blanket public performance licences or distribute copyrighted recordings. Commercial venues and hosts in Canada are responsible for maintaining active licences through **Entandem** (**SOCAN** & **Re:Sound**), or their respective local performing rights organizations outside Canada.
- **Bring-Your-Own-Media (BYOM)**: Local folders and read-only Google Drive vaults are indexed strictly per account for the host's own session use. Hosts and venues are solely responsible for ensuring all local or cloud-stored media files were legally acquired and properly licensed for commercial playback.
- **Real-Time AI Stem Separation**: Stem isolation processes audio transiently in real time solely for live DJ mixing and vocal-guide playback and does not grant permission to record, export, or distribute derivative works from copyrighted recordings.
- **Trademarks**: **ShowDrive™** and the ShowDrive logo are trademarks of **ShowDrive**. All third-party product names, services, hardware controllers, DAWs, and licensing organizations referenced for compatibility remain the property of their respective owners with no implied affiliation or endorsement.
