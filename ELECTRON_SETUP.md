# ShowDrive Desktop (Electron) Build Guide

This repo is pre-configured with `electron/main.cjs`, `electron/preload.cjs`, `electron-builder.yml`, and ShowDrive app icons (`electron/assets/icon.ico` and `electron/assets/icon.png`) without changing the web deployment build.

## How Cloud + Offline Mode Works
- **Cloud-Connected (Default):** On launch, the desktop app connects directly to **`https://showdrive.ca`** so host logins, Google Sign-In, Google Drive folder scanning, Stripe subscriptions, venues, and guest QR rooms stay 100% synced between web and desktop—with zero `.env` setup required on host machines.
- **System-Browser Google Sign-In:** Because Google blocks OAuth inside embedded Electron windows, clicking **Sign in with Google** automatically opens `showdrive.ca` in your standard system browser (Chrome/Edge/Safari), completes verification there, and hands the token back to ShowDrive Desktop over a one-time CSRF-verified `127.0.0.1` callback. *(Make sure your latest repo commit is deployed to `https://showdrive.ca` so the browser handoff page is live.)*
- **Automatic Offline Fallback:** If a venue has no internet at startup, ShowDrive automatically starts its embedded local server (`http://127.0.0.1:3000`) and saves local show data in `%APPDATA%\ShowDrive\data` (Windows) or `~/Library/Application Support/ShowDrive/data` (macOS).
- **Optional Overrides (`%APPDATA%\ShowDrive\.env`):**
  - `SHOWDRIVE_CLOUD_URL=https://showdrive.ca` — point to a custom or staging server URL.
  - `SHOWDRIVE_MODE=local` — force offline local booth mode even when online.
- **Multi-Monitor Stage Popouts:** If a second monitor/TV/projector is connected, popping out **Stage Display** or **Video Output** automatically opens on the secondary display.

## 1. Prerequisites (on your desktop PC)
- Install **Node.js 20 LTS or 22 LTS** from https://nodejs.org
- Pull or unzip the latest ShowDrive repository onto your desktop.

## 2. Install Dependencies
```cmd
npm install
npm install -D electron electron-builder
npm approve-scripts electron
```

## 3. Test Locally in a Desktop Window
```cmd
npm run electron:dev
```

## 4. Build the Installer
`electron/assets/icon.ico` (Windows multi-resolution 16px–256px) and `electron/assets/icon.png` (512×512) are already generated from the ShowDrive logo and tracked in Git.

- **Windows `.exe` installer:**
  ```cmd
  npm run electron:build:win
  ```
- **macOS `.dmg` installer (run on a Mac, add `electron/assets/icon.icns` if desired):**
  ```bash
  npm run electron:build:mac
  ```

Your compiled installer (**`ShowDrive Setup 1.0.0.exe`**) and portable build (**`win-unpacked\ShowDrive.exe`**) will appear inside the `release\` folder.

## 5. Live Venue Wi-Fi & Firewall Note
If you run in offline local mode on Windows, click **Allow access on Private networks** on the first Windows Firewall prompt so guests on venue Wi-Fi can join over LAN.
