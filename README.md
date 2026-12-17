# ShowDrive

**All-in-One Dual-Deck DJ Booth, Live Karaoke Venue Console, Crowd Game Shows & Integrated Recording Studio**

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2B-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Managed_or_Local-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

**ShowDrive** ([showdrive.ca](https://showdrive.ca)) is a full-stack live entertainment operating system for DJs, karaoke hosts (KJs), audio engineers, and hospitality venues. One unified booth powers beat-matched dual-deck DJ mixing with 5-stem AI isolation and room acoustic tuning, zero-download mobile karaoke queues, interactive crowd game shows, an integrated multi-angle recording studio & mini-DAW, and Stripe Connect Express contractor engineer payouts.

---

## Table of Contents

- [Core Features](#core-features)
- [Tech Stack & Architecture](#tech-stack--architecture)
- [Project Structure](#project-structure)
- [Getting Started (Local Development)](#getting-started-local-development)
- [Environment Variables](#environment-variables)
- [Production Build & Deployment (Canner)](#production-build--deployment-canner)
- [API & WebSocket Overview](#api--websocket-overview)
- [Contractor Payouts & Canadian Compliance](#contractor-payouts--canadian-compliance)
- [Music Licensing & Trademarks](#music-licensing--trademarks)

---

## Core Features

### Dual-Deck DJ Booth
- **Beat-Matched Dual-Deck Mixing**: Independent Deck A and Deck B playback with crossfader, auto-fade presets, pitch/BPM sync, pulsing **Beat Grid**, instant loop presets, **Set Cue / Cue** transport, and active-deck safeguards.
- **5-Stem AI Audio Isolation**: Isolate or mute **Vocals, Drums, Bass, Guitar, and Keys** in real time for live mashups or vocal-guide karaoke playback using in-browser Web Audio + ONNX/Demucs neural separation, with saved stem caching.
- **Frequency Analyzer & Room Acoustic Tuning**: Real-time booth spectrum analyzer with automated room acoustic tuning EQ straight from your booth microphone, paired with universal room loudness normalization and `-2 dB` brickwall peak limiting.
- **Hardware MIDI, Auto-Mix Playlists & Soundboard**: Class-compliant USB MIDI controller mapping via the Web MIDI API, one-click saved playlist auto-play, expandable folder tree & crate management, 8 customizable live FX pads, and microphone talkover ducking.

### Live Karaoke Venue & Queue Management
- **Zero-Download Mobile Guest Joining via Room Code**: Guests scan the venue QR code or enter a Room Code directly on the landing page to browse songs, import personal YouTube karaoke playlists, submit requests, rate performances (1–10 stars), and climb the venue leaderboard with no app download required.
- **Real-Time Rotation Queue**: Instant WebSocket-synced singer rotation with reorder controls, singer status (`On Deck`, `Paused`, `Calling Singer`), key-shift indicators, and seamless Karaoke ↔ Auto-DJ crossfade transitions.
- **Walk-Up Booth Kiosk & Multi-Screen Stage Displays**: Dedicated kiosk check-in mode plus pop-out HDMI/TV stage windows for synchronized lyrics/video, upcoming singer tickers, live happy-hour promos, and crowd scoreboards.

### Interactive Crowd Game Shows & Trivia
- **Fact-Checked Topic Game Show Engine**: Generate randomized, search-grounded trivia packs on any crowd topic with configurable question count, difficulty, and era focus.
- **Full Venue Game Library**: Live Trivia Battles with speed combos, **Singer Fortune Wheel**, **3-Round Vocal Championship**, **Music Bingo**, and real-time audience polls—toggleable right inside the booth when running a live night.

### Integrated Recording Studio & Internal Mini-DAW / Video Studio
- **Multi-Angle Phone Video Sync**: Performers record stage video on their phones inside the Singer App while ShowDrive captures clean board audio; takes upload automatically into the **Internal Mini-DAW & Video Studio** for audio/video alignment, live Video FX (Color Grade, Glow, Audio-Reactive Spectrum), host review, and zero-storage cloud download delivery.
- **Sunday Original Sessions & Copyright Screening**: Artists submit original WAV tracks, lyrics, and ownership proof ahead of time with automated copyright screening, event slot scheduling, and turnover buffers.
- **Live Band Capture & Multi-Input Jam Patchbay**: Patch multiple microphones, USB audio interfaces, webcams, and hardware output buses (Main PA, Stage Monitors, Headphones Cue), stack per-channel or master Audio Plug-Ins (EQ, Compressor, Tape Drive, Reverb, Delay, Chorus), and enforce automatic package recording time limits.

### Contractor Payouts & Compliance
- **Stripe Connect Express Escrow Payouts**: Audio engineers and hosts set their own custom engineering rates on top of ShowDrive's transparent production base; artist session payments hold in escrow and release directly to connected engineer bank accounts via Stripe Connect Express once masters are approved and delivered.
- **PIPEDA, Quebec Law 25 & CASL Compliance**: Built-in Compliance Center with self-service JSON data portability export, permanent account erasure (including automatic Stripe cancellation), express unchecked-by-default CASL marketing opt-in, and zero third-party ad trackers.
- **CRA T2125 Tax Exports**: One-click CSV ledger exports of contractor engineering payouts, platform fees, and net earnings formatted for Canadian **CRA Form T2125** (Statement of Business or Professional Activities) bookkeeping.

### Media Vault & Bring-Your-Own-Media (BYOM)
- **Large Local Library Indexing (50,000–250,000+ Tracks)**: Mount and index local folders via the File System Access API (`ZIP/CDG+MP3`, `MP3`, `MP4`, `MKV`, `WAV`, `FLAC`, `M4A`, `WEBM`) with IndexedDB caching and drag-and-drop playlist organization.
- **Host-Only Read-Only Google Drive Vaults**: Optional read-only Google Drive folder scanning during Host onboarding and booth settings.
- **YouTube Search & Playlist Import**: Stream official YouTube IFrame Player embeds and parse playlist URLs directly into host decks or guest song lists.

---

## Tech Stack & Architecture

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion |
| **Backend** | Node.js 20+, Express 4, `ws` WebSocket Server, `esbuild` production bundling |
| **Audio, Video & AI** | Web Audio API, Web MIDI API, `demucs-web`, `onnxruntime-web`, `@google/genai` |
| **Database & Storage** | PostgreSQL (`pg`) with automatic schema creation; local disk JSON fallback for development; browser IndexedDB caching |
| **Auth & Security** | Node `scrypt` password hashing, AES-256-GCM encrypted user profiles, JWT (`HttpOnly; Secure; SameSite=None; Partitioned` cookies + Bearer headers), server-verified slider-puzzle human verification, Google Identity Services OAuth2 |
| **Billing & Payouts** | Stripe Checkout, Stripe Connect Express Escrow Payouts, Stripe Webhooks, Stripe Customer Portal (CAD pricing) |

---

## Project Structure

```text
.
├── server.ts                  # Express REST API, WebSocket hub, Vite dev/prod static host
├── index.html                 # App entry HTML & SEO metadata
├── vite.config.ts             # Vite + React + Tailwind v4 build config
├── DEPLOY_CANNER.md           # Step-by-step Canner (canner.ca) deployment guide
├── .env.example               # Environment variable template (no secrets)
├── public/                    # Static icons, PWA manifest, and public assets
└── src/
    ├── App.tsx                # Root SPA shell, auth hydration, WebSocket sync, workflow mode routing
    ├── components/            # Modular UI consoles (Dual-Deck DJ/Karaoke Studio, Recording Studio &
    │                          # Mini-DAW, Trivia/Games, Media Vault, Stage Display, Guest Mobile Console,
    │                          # Booth Setup Checklist, Compliance & Billing Modals)
    ├── data/                  # Subscription plan catalog, licensing guides, built-in trivia packs
    ├── hooks/                 # Custom React hooks (SEO metadata, PWA install, audio/MIDI/room helpers)
    ├── server/                # Backend modules (PostgreSQL layer, auth security & puzzle engine,
    │                          # Stripe Checkout & Connect Express payouts, Gemini game show engine)
    ├── services/              # Client API & IndexedDB asset caching services
    ├── types/                 # Shared TypeScript interfaces for rooms, decks, tracks, sessions, and users
    └── utils/                 # Audio/CD+G/stem engines, Beat Grid, Room EQ, Google Drive scanner, MIDI & video routers
```

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js** `>= 20.0.0` (with `npm`, standardized on `package-lock.json`)
- Optional: **PostgreSQL** (if `DATABASE_URL` is omitted, ShowDrive uses local JSON fallback files in `DATA_DIR` for local development)

### 1. Clone & Install
```bash
git clone <your-github-repo-url>
cd <your-repo-folder>
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in the values you need:
```bash
cp .env.example .env
```
No external credentials are required for basic local development—the server generates an in-memory JWT fallback and stores dev state locally. Populate optional keys below for PostgreSQL persistence, Gemini trivia generation, YouTube Search, Google Sign-In/Drive, and Stripe Billing / Connect Express payouts.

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
| `npm run clean` | Removes build output (`dist/`) |

---

## Environment Variables

Define all secrets in your hosting provider's environment settings (never commit `.env` to Git):

### Core Server & Database
| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | Auto/Optional | HTTP/WebSocket port (defaults to `3000`) |
| `NODE_ENV` | Production | Set to `production` in deployed environments |
| `APP_URL` | Production | Canonical public app URL (e.g., `https://showdrive.ca`) |
| `JWT_SECRET` | Production | Strong random string used to sign session JWTs |
| `STORAGE_ENCRYPTION_SECRET` | Production | Separate strong random string for AES-256-GCM profile encryption at rest |
| `DATABASE_URL` | Recommended | PostgreSQL connection string (auto-creates all tables on boot) |
| `DATABASE_SSL` | Optional | Set `true` / `false` to override default PostgreSQL SSL detection |
| `DATA_DIR` | Optional | Local directory for JSON fallback snapshots when PostgreSQL is not configured |

### AI, Media & Google Integrations
| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | For Live Trivia Gen | Server-side Gemini API key powering the Fact-Checked Topic Game Show Engine |
| `YOUTUBE_API_KEY` | For YT Search | Server-side YouTube Data API v3 key for built-in Host Karaoke & Music Search |
| `VITE_GOOGLE_OAUTH_CLIENT_ID` | For Google Sign-In | Public Google Cloud OAuth 2.0 Web Client ID (`*.apps.googleusercontent.com`)—never paste a Client Secret (`GOCSPX-...`) |
| `VITE_GOOGLE_DRIVE_API_KEY` | Optional | Public Google API key for scanning link-shared Google Drive folders |

### Stripe Billing & Connect Express Payouts (CAD)
| Variable | Required | Description |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | For Live Billing/Payouts | Server-side Stripe secret key (`sk_live_...` or `sk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | For Live Billing/Payouts | Stripe webhook signing secret (`whsec_...`) for `/api/stripe/webhook` |
| `STRIPE_AUTOMATIC_TAX` | Optional | Enable Stripe Automatic Tax (`true` / `false`) for GST/HST/QST/PST |
| `STRIPE_PRICE_PARTY_PASS` | Optional | Stripe Price ID for Party Pass (24h) |
| `STRIPE_PRICE_ONE_WEEK` | Optional | Stripe Price ID for One Week Pass (7d) |
| `STRIPE_PRICE_CREATOR` | Optional | Stripe Price ID for Home Party & Creator Monthly |
| `STRIPE_PRICE_PRO_DJ` | Optional | Stripe Price ID for Pro DJ & Karaoke Host Monthly |
| `STRIPE_PRICE_BUSINESS` | Optional | Stripe Price ID for Commercial Business Monthly |

---

## Production Build & Deployment (Canner)

ShowDrive is pre-configured for **Canner (`canner.ca`)** Canadian cloud hosting with managed PostgreSQL and zero extra Docker configuration. See [`DEPLOY_CANNER.md`](./DEPLOY_CANNER.md) for the complete deployment walkthrough.

Quick checklist for Canner / Node.js hosts:
1. **Build Command**: `npm run build`
2. **Start Command**: `npm start`
3. **Health Check Path**: `/api/health`
4. **Google Cloud OAuth (if enabled)**: Add your production domain (e.g., `https://showdrive.ca`) to **Authorized JavaScript origins** in Google Cloud Console.
5. **Stripe Webhook (if enabled)**: Point your Stripe webhook endpoint to `https://<your-domain>/api/stripe/webhook`.

---

## API & WebSocket Overview

| Area | Endpoints |
| --- | --- |
| **Health** | `GET /api/health`, `GET /healthz` |
| **Authentication** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/auth/public-config` |
| **Human Verification** | `POST /api/auth/puzzle/challenge`, `GET /api/auth/puzzle/stage/:challengeId`, `POST /api/auth/puzzle/verify` |
| **Media & Streaming** | `GET/POST /api/media/*`, `POST /api/streaming/parse-playlist`, `POST /api/streaming/populate-queue`, `GET /api/youtube/search` |
| **Recording Studio & Payouts** | `GET/POST /api/studio/*`, Stripe Connect Express onboarding, escrow payout release, and CRA T2125 CSV export routes |
| **Game Shows & Trivia** | `GET /api/trivia/questions`, `POST /api/gameshow/generate-questions` |
| **Subscriptions & Billing** | `GET /api/subscriptions/status`, `POST /api/subscriptions/start-free-trial`, `POST /api/stripe/create-checkout-session`, `POST /api/stripe/verify-session`, `POST /api/stripe/customer-portal`, `POST /api/stripe/webhook` |
| **Privacy & Compliance** | `GET /api/privacy/export`, `POST /api/privacy/marketing-consent`, `DELETE /api/privacy/account`, `POST /api/privacy/contact` |
| **Real-Time Sync** | WebSocket server on the same HTTP/HTTPS origin (`ws://` / `wss://`) synchronizing room state, singer queues, deck playback, trivia timers, polls, and sound triggers |

---

## Contractor Payouts & Canadian Compliance

- **Authentication & Data Protection**: Salted `scrypt` password hashing, AES-256-GCM encrypted user profiles, sliding-window rate limiting on auth & puzzle routes, server-side CSRF validation on cookie-authenticated mutations, and strict server-side secret isolation.
- **Stripe Connect Express & CRA T2125 Reporting**: Independent audio engineers onboard directly via Stripe Connect Express to receive automated escrow payouts upon master approval and export annual earnings ledgers formatted for **CRA Form T2125**.
- **Canadian Privacy (PIPEDA & Quebec Law 25)**: Built-in Compliance Center with self-service JSON data portability export, permanent account erasure (including automatic Stripe cancellation), and zero third-party advertising trackers.
- **CASL Anti-Spam**: Express, unchecked-by-default marketing opt-in with instant one-click unsubscribe.

---

## Music Licensing & Trademarks

- **Public Performance Licensing**: ShowDrive is a software console and does not grant blanket public performance licences or distribute copyrighted recordings. Commercial venues and hosts in Canada are responsible for maintaining active licences through **Entandem** (**SOCAN** & **Re:Sound**), or their respective local performing rights organizations outside Canada.
- **Bring-Your-Own-Media (BYOM)**: Local folders and read-only Google Drive vaults are indexed strictly per account for the host's own session use. Hosts and venues are solely responsible for ensuring all local or cloud-stored media files were legally acquired and properly licensed for commercial playback.
- **Real-Time AI Stem Separation**: Stem isolation processes audio transiently in real time solely for live DJ mixing and vocal-guide playback and does not grant permission to record, export, or distribute derivative works from copyrighted recordings.
- **Trademarks**: **ShowDrive™** and the ShowDrive logo are trademarks of **ShowDrive**. All third-party product names, services, hardware controllers, and licensing organizations referenced for compatibility remain the property of their respective owners with no implied affiliation or endorsement.
