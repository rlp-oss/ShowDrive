# ShowDrive Desktop (Electron) Build Guide

This repo is pre-configured with `electron/main.cjs`, `electron/preload.cjs`, and `electron-builder.yml` without changing the web deployment build.

## 1. Prerequisites (on your desktop PC)
- Install **Node.js 20 LTS or 22 LTS** from https://nodejs.org
- Clone or unzip this project folder onto your desktop.

## 2. Install Dependencies
```bash
npm install
npm install -D electron electron-builder
```

## 3. Test Locally in a Desktop Window
```bash
npm run electron:dev
```
This builds the web frontend + Node server into `dist/` and launches the native ShowDrive window.
- Persistent show data, venues, and recordings are saved in your OS user data folder (`%APPDATA%\ShowDrive\data` on Windows, `~/Library/Application Support/ShowDrive/data` on macOS).
- If you connect a second monitor/TV, popping out **Stage Display** or **Video Output** automatically opens on the secondary screen.
- Optional runtime secrets (Stripe, Gemini, SMTP, `MASTER_ADMIN_EMAILS`) can be placed in `%APPDATA%\ShowDrive\.env` (never bake private keys into an installer you distribute).

## 4. Add App Icons (Optional before packaging)
Create a `build/` folder in the project root and add:
- `build/icon.ico` (256×256 Windows icon)
- `build/icon.icns` (macOS icon, if building on Mac)

## 5. Build the Installer
- **Windows `.exe` installer:**
  ```bash
  npm run electron:build:win
  ```
- **macOS `.dmg` installer (run on a Mac):**
  ```bash
  npm run electron:build:mac
  ```

Your compiled installer will appear inside the `release/` folder.

## 6. Live Venue Wi-Fi Note
When launching on Windows for the first time, Windows Firewall will prompt for network access—click **Allow access on Private networks** so guests on the venue Wi-Fi can scan the QR code and join over LAN.
