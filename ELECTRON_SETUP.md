# ShowDrive Desktop (Electron) Build Guide

This repo is pre-configured with `electron/main.cjs`, `electron/preload.cjs`, and `electron-builder.yml` without changing the web deployment build.

## How Cloud + Offline Mode Works
- **Cloud-Connected (Default):** On launch, the desktop app connects directly to **`https://showdrive.ca`** so host logins, Google Sign-In, Google Drive folder scanning, Stripe subscriptions, venues, and guest QR rooms stay 100% synced between web and desktop—with zero `.env` setup required on host machines.
- **Automatic Offline Fallback:** If a venue has no internet at startup, ShowDrive automatically starts its embedded local server (`http://127.0.0.1:3000`) and saves local show data in `%APPDATA%\ShowDrive\data` (Windows) or `~/Library/Application Support/ShowDrive/data` (macOS).
- **Optional Overrides (`%APPDATA%\ShowDrive\.env`):**
  - `SHOWDRIVE_CLOUD_URL=https://showdrive.ca` — point to a custom/staging server URL.
  - `SHOWDRIVE_MODE=local` — force offline local booth mode even when online.
- **Multi-Monitor Stage Popouts:** If a second monitor/TV/projector is connected, popping out **Stage Display** or **Video Output** automatically opens on the secondary display.

## 1. Prerequisites (on your desktop PC)
- Install **Node.js 20 LTS or 22 LTS** from https://nodejs.org
- Clone or unzip this project folder onto your desktop.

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

## 4. Add App Icons (Optional before packaging)
Create a `build/` folder in the project root and add:
- `build/icon.ico` (256×256 Windows icon)
- `build/icon.icns` (macOS icon, if building on Mac)

## 5. Build the Installer
- **Windows `.exe` installer:**
  ```cmd
  npm run electron:build:win
  ```
- **macOS `.dmg` installer (run on a Mac):**
  ```bash
  npm run electron:build:mac
  ```

Your compiled installer (`ShowDrive Setup 1.0.0.exe`) will appear inside the `release/` folder.
