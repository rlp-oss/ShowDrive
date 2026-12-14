# Deploying ShowDrive to Canner (canner.ca)

This repository is pre-configured for **Canner (`canner.ca`)** native Node.js hosting — no `Dockerfile` or `canner.toml` is required, and all external paid APIs have been removed so your hosting bill stays predictable on your monthly Canner plan.

## What Is Already Configured

- **Dynamic Port Binding**: `server.ts` listens on `process.env.PORT` (defaulting to `3000` locally) on `0.0.0.0`.
- **Low-Memory Production Build**: `npm run build` compiles the React client (`vite build`) and bundles the Express + WebSocket server into `dist/server.mjs` via `esbuild`.
- **Production Start Command**: `npm start` runs `NODE_ENV=production node dist/server.mjs` without loading `tsx` or Vite dev middleware in production (saves ~100–250 MB RAM on entry-tier plans).
- **Reverse Proxy & WebSockets**: `trust proxy` is enabled, WebSocket heartbeat pings keep live DJ/guest connections alive behind Canner's TLS terminator, and the client automatically upgrades to `wss://` over HTTPS.
- **Automatic Legacy Domain Redirect**: Once `APP_URL` is set to `https://showdrive.ca`, any traffic hitting `crowdpilotpro.ca`, `www.crowdpilotpro.ca`, or `www.showdrive.ca` automatically receives an HTTPS `301` redirect to `https://showdrive.ca` (preserving QR paths & query strings, while keeping `/.well-known/`, `/api/health`, and `/api/stripe/webhook` working smoothly).
- **Automatic PostgreSQL Persistence (`DATABASE_URL`)**: Canner automatically provisions a managed PostgreSQL database and injects `DATABASE_URL`. On startup, ShowDrive automatically creates tables (`cp_users`, `cp_media_databases`, `cp_media_tracks`, `cp_playlists`, `cp_app_state`) and persists user accounts, host schedules, singer points/profiles, playlists, and your entire 250k+ `K:` karaoke catalog on disk instead of Node RAM.
- **Health Checks & Graceful Shutdown**: `/api/health` and `/healthz` return HTTP `200` along with `database: { mode: "postgres", connected: true }`, and `SIGTERM`/`SIGINT` cleanly close active WebSocket sessions and database connections on redeploys.
- **Zero External API Costs**: Runs 100% self-contained on Canner with IndexedDB client caching.

---

## Option 1: Deploy via GitHub (Recommended)

1. Push this repository to a GitHub repository in your account.
2. Log in to your **Canner (`canner.ca`)** dashboard and click **New Project** -> **Import from GitHub**.
3. Select this repository. Canner automatically detects **Node.js** from `package.json`:
   - **Build Command**: `npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path** (if prompted): `/api/health`
4. Add your **Environment Variables** in the Canner project settings:
   - `NODE_ENV` = `production`
   - `APP_URL` = `https://showdrive.ca`
   - `JWT_SECRET` = *(strong random string)*
   - `STORAGE_ENCRYPTION_SECRET` = *(different strong random string)*
   - *(Note: Canner injects `PORT` and `DATABASE_URL` automatically—you don't need to set `DATA_DIR`.)*
5. Click **Deploy**, then visit `https://showdrive.ca/api/health` and confirm `"database": { "mode": "postgres", "connected": true }`.

---

## Option 2: Deploy via Canner CLI

From your local machine inside the cloned repository:

```bash
npm install -g @canner-ca/cli
canner login
canner init
canner deploy --follow
```

---

## Getting the Most Out of Your Canner Plan

- **Included Managed PostgreSQL**: Stores your entire 250,000+ `K:` karaoke catalog, host schedules, user logins, singer points, badges, leaderboard, playlists, and wishlist permanently across redeploys—using almost zero Node.js RAM!
- **Always-On App Slots**: Assign ShowDrive to an Always-On slot so your venue app never sleeps mid-show.
- **Custom Domain + Auto-TLS**: Point `showdrive.ca` and `www.showdrive.ca` directly in Canner with free Let's Encrypt HTTPS and automatic `wss://` WebSocket upgrades.
- **Automatic Database Backups**: Schedule automatic Postgres backups directly in the Canner dashboard so your singer points and library index are always safe.
- **Branch Preview Deployments**: Test new features on a Git branch using Canner's automatic preview URLs before pushing to your live show URL.
- **Private S3-Compatible Object Storage**: Every Canner project includes a private S3 bucket—great for future upgrades like storing custom DJ sound FX audio drops, singer avatars, or venue sponsor banners.
- **Scheduled Jobs / Cron**: Canner includes built-in scheduled jobs/queries for automated weekly leaderboard resets, monthly prize rollups, or show cleanup tasks.

