# ShowDrive

**All-in-One Live Karaoke Venue, Dual-Deck DJ Booth & Interactive Crowd Game Show Platform**

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2B-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Managed_or_Local-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

**ShowDrive** ([showdrive.ca](https://showdrive.ca))—built and operated by **Great Canadian Hub**—is a full-stack live entertainment operating system for karaoke hosts (KJs), mobile & club DJs, and hospitality venues. One browser-based booth drives dual-deck DJ mixing with 5-stem AI audio isolation, real-time QR singer queues, multi-screen venue stage displays, and live interactive crowd games—while guests join free from their phones with zero app downloads.

---

## Table of Contents

- [Core Features](#core-features)
- [Tech Stack & Architecture](#tech-stack--architecture)
- [Project Structure](#project-structure)
- [Getting Started (Local Development)](#getting-started-local-development)
- [Environment Variables](#environment-variables)
- [Production Build & Deployment (Canner)](#production-build--deployment-canner)
- [API & WebSocket Overview](#api--websocket-overview)
- [Security & Canadian Compliance](#security--canadian-compliance)
- [Music Licensing & Trademarks](#music-licensing--trademarks)

---

## Core Features

### Live Karaoke Venue Console
- **Real-Time Rotation Queue**: Instant WebSocket-synced singer rotation with drag/reorder controls, singer status (`On Deck`, `Paused`, `Calling Singer`), key-shift indicators, and one-click `Load Next` cueing to the Master Deck.
- **Free Guest Mobile Controller**: Audience members scan the venue QR code or enter a room code to browse songs, import their personal YouTube karaoke playlists, submit requests, rate performances anonymously (1–10 stars), and earn permanent badges and leaderboard points.
- **Walk-Up Booth Kiosk Station**: Dedicated kiosk mode for local tablet or booth check-ins.
- **Multi-Screen Stage Displays**: Launch dedicated full-screen HDMI/TV stage windows for lyrics/video, upcoming singer tickers, live happy-hour promos, and crowd game scoreboards.

### Dual-Deck DJ Studio & 5-Stem AI Isolator
- **Dual-Deck Mixing Console**: Independent Deck A and Deck B playback with crossfader, volume/EQ faders, pitch/BPM controls, responsive **Set Cue** / **Cue** transport controls, and active-deck playback safeguards to prevent accidental crossovers.
- **Real-Time 5-Stem AI Isolator**: Isolate or mute **Vocals, Drums, Bass, Guitar, and Keys** in real time for live DJ mashups or vocal-guide karaoke playback (powered by Web Audio + ONNX/Demucs neural separation in the browser).
- **Hardware MIDI & Soundboard**: Class-compliant USB MIDI controller mapping via the Web MIDI API, 8 customizable live sound FX pads, and microphone talkover ducking.

### Interactive Crowd Game Show Suite
- **Fact-Checked Topic Game Show Engine**: Generate fresh, randomized, Google Search-grounded trivia packs on any crowd topic (with configurable question count, difficulty, and era focus).
- **Full Venue Game Library**: Live Trivia Battles with speed combos, **Singer Fortune Wheel**, **3-Round Vocal Championship**, **Music Bingo**, **Speed Trap**, and real-time audience polls.

### Media Vault & Bring-Your-Own-Media (BYOM)
- **Large Local Library Indexing (50,000–250,000+ Tracks)**: Scan local folders directly via the File System Access API (`ZIP/CDG+MP3`, `MP3`, `MP4`, `MKV`, `WAV`, `FLAC`, `M4A`, `WEBM`, and more) with fast server/IndexedDB pagination and non-destructive soft-archive management.
- **Read-Only Google Drive Vaults**: Optional per-account Google Drive scanning (read-only) for personal host media folders.
- **Built-In YouTube Search & Playlist Import**: Stream official YouTube IFrame Player embeds and parse playlist URLs directly into host decks or guest song lists.

### Host Plans, Billing & Venue Rosters
- **100% Free for Guests**: Singers and trivia players never pay or enter a credit card.
- **14-Day Free Host Trial & Flexible CAD Plans**: Party Pass (24h), One Week Pass (7d), Home Party & Creator, Pro DJ & Karaoke Host, and Commercial Business subscriptions powered by Stripe Checkout and Customer Billing Portal.
- **Multi-Venue Presets & Host Rosters**: Save venue configurations, manage assigned staff/hosts with unique Venue Host Codes, and switch venues cleanly from the collapsible master side menu.

---

## Tech Stack & Architecture

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion |
| **Backend** | Node.js 20+, Express 4, `ws` WebSocket Server, `esbuild` production bundling |
| **Audio & AI** | Web Audio API, Web MIDI API, `demucs-web`, `onnxruntime-web`, `@google/genai` |
| **Database & Storage** | PostgreSQL (`pg`) with automatic schema creation; local disk JSON fallback for development; browser IndexedDB caching |
| **Auth & Security** | Node `scrypt` password hashing (with legacy `bcrypt` migration), AES-256-GCM encrypted user profiles, JWT (`HttpOnly; Secure; SameSite=None; Partitioned` cookies + Bearer headers), server-verified slider-puzzle human verification, Google Identity Services OAuth2 |
| **Billing** | Stripe Checkout, Stripe Webhooks, Stripe Customer Portal (CAD all-in pricing) |

---

## Project Structure

```text
.
├── server.ts                  # Express REST API, WebSocket hub, Vite dev/prod static host
├── index.html                 # App entry HTML & SEO metadata
├── vite.config.ts             # Vite + React + Tailwind v4 build config
├── DEPLOY_CANNER.md           # Step-by-step Canner (canner.ca) deployment guide
├── .env.example               # Environment variable template (no secrets)
├── public/                    # Static icons, manifest, and public assets
└── src/
    ├── App.tsx                # Root SPA shell, auth hydration, WebSocket sync, console routing
    ├── components/            # Modular UI consoles (Karaoke, DJ Studio, Trivia, Media Vault,
    │                          # Stage Display, Guest Mobile Console, Compliance & Billing Modals)
    ├── data/                  # Subscription plan catalog, licensing guides, built-in trivia packs
    ├── hooks/                 # Custom React hooks (SEO metadata, audio/MIDI/room helpers)
    ├── server/                # Backend modules (PostgreSQL layer, auth security & puzzle engine,
    │                          # Stripe service, Gemini fact-checked game show engine, legal pages)
    ├── services/              # Client API & IndexedDB asset caching services
    ├── types/                 # Shared TypeScript interfaces for rooms, decks, tracks, and users
    └── utils/                 # Audio/CD+G/stem engines, Google Drive scanner, MIDI & video routers
```

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js** `>= 20.0.0` (includes `npm`)
- Optional: **PostgreSQL** (if `DATABASE_URL` is omitted, ShowDrive runs automatically using local JSON storage in `DATA_DIR` for quick local testing)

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
At minimum for local development, no external credentials are required—the server generates an in-memory JWT fallback and stores dev state locally. For production or full feature testing (Gemini trivia generation, Stripe billing, YouTube Search, Google Sign-In/Drive, PostgreSQL), populate the corresponding keys from the table below.

### 3. Start the Development Server
```bash
npm run dev
```
The full-stack server (Express API + WebSockets + Vite client middleware) starts on **`http://localhost:3000`**.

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
| `PORT` | Auto/Optional | HTTP/WebSocket port (defaults to `3000`, injected automatically on Canner) |
| `NODE_ENV` | Production | Set to `production` in deployed environments |
| `APP_URL` | Production | Canonical public app URL (e.g., `https://showdrive.ca`) |
| `JWT_SECRET` | Production | Strong random string used to sign session JWTs |
| `STORAGE_ENCRYPTION_SECRET` | Production | Separate strong random string for AES-256-GCM profile encryption at rest |
| `DATABASE_URL` | Recommended | PostgreSQL connection string (auto-creates all `cp_*` tables on boot) |
| `DATABASE_SSL` | Optional | Set `true` / `false` to override default PostgreSQL SSL detection |
| `DATA_DIR` | Optional | Local directory for JSON fallback snapshots when PostgreSQL is not configured |

### AI, Media & Google Integrations
| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | For Live Trivia Gen | Server-side Gemini API key powering the Fact-Checked Topic Game Show Engine |
| `YOUTUBE_API_KEY` | For YT Search | Server-side YouTube Data API v3 key for built-in Host Karaoke Search |
| `VITE_GOOGLE_OAUTH_CLIENT_ID` | For Google Sign-In | Public Google Cloud OAuth 2.0 Web Client ID (`*.apps.googleusercontent.com`)—never paste a Client Secret (`GOCSPX-...`) |
| `VITE_GOOGLE_DRIVE_API_KEY` | Optional | Public Google API key for scanning link-shared Google Drive folders |

### Stripe Billing (CAD)
| Variable | Required | Description |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | For Live Billing | Server-side Stripe secret key (`sk_live_...` or `sk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | For Live Billing | Stripe webhook signing secret (`whsec_...`) for `/api/stripe/webhook` |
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
3. **Health Check Path**: `/api/health` (returns HTTP `200` with `{ status: "ok", database: { mode: "postgres", connected: true } }`)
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
| **Game Shows & Trivia** | `GET /api/trivia/questions`, `POST /api/gameshow/generate-questions` |
| **Subscriptions & Billing** | `GET /api/subscriptions/status`, `POST /api/subscriptions/start-free-trial`, `POST /api/stripe/create-checkout-session`, `POST /api/stripe/verify-session`, `POST /api/stripe/customer-portal`, `POST /api/stripe/webhook` |
| **Privacy & Compliance** | `GET /api/privacy/export`, `POST /api/privacy/marketing-consent`, `DELETE /api/privacy/account`, `POST /api/privacy/contact` |
| **Real-Time Sync** | WebSocket server on the same HTTP/HTTPS origin (`ws://` / `wss://`) synchronizing room state, singer queues, deck playback, trivia timers, polls, and sound triggers |

---

## Security & Canadian Compliance

- **Authentication & Data Protection**: Salted `scrypt` password hashing, AES-256-GCM encrypted user profiles, sliding-window rate limiting on auth & puzzle routes, server-side CSRF validation on cookie-authenticated mutations, and strict server-side secret isolation (`GEMINI_API_KEY`, `YOUTUBE_API_KEY`, `STRIPE_SECRET_KEY`).
- **Canadian Privacy (PIPEDA & Quebec Law 25)**: Built-in Compliance Center with self-service JSON data portability export, permanent account erasure (including automatic Stripe cancellation), and zero third-party advertising trackers.
- **CASL Anti-Spam**: Express, unchecked-by-default marketing opt-in with instant one-click unsubscribe.

---

## Music Licensing & Trademarks

- **Public Performance Licensing**: ShowDrive is a software console and does not grant blanket public performance licences or distribute copyrighted recordings. Commercial venues and hosts in Canada are responsible for maintaining active licences through **Entandem** (**SOCAN** & **Re:Sound**), or their respective local performing rights organizations outside Canada.
- **Bring-Your-Own-Media (BYOM)**: Local folders and read-only Google Drive vaults are indexed strictly per account for the host's own session use. Hosts and venues are solely responsible for ensuring all local or cloud-stored media files were legally acquired and properly licensed for commercial playback.
- **Real-Time AI Stem Separation**: Stem isolation processes audio transiently in real time solely for live DJ mixing and vocal-guide playback and does not grant permission to record, export, or distribute derivative works from copyrighted recordings.
- **Trademarks**: **ShowDrive™** is a trademark of **Great Canadian Hub**. All third-party product names, services, hardware controllers, and licensing organizations referenced for compatibility remain the property of their respective owners with no implied affiliation or endorsement.
