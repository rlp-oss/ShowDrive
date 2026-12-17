import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  X,
  BookOpen,
  Laptop,
  Cable,
  HardDrive,
  Terminal,
  Copy,
  Check,
  MonitorDown,
  FolderPlus,
} from 'lucide-react';
import {
  subscribeToOpenLocalBridgeGuide,
  useLocalBridgeStatus,
} from '../utils/localBridgeStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { hasDawBridgeAccess } from '../data/subscriptionPlans';
import type { HostSubscriptionStatus } from '../types';

interface LocalBridgeStatusPillProps {
  /** 'header' keeps ultra-compact mobile styling for <400px viewports; 'toolbar' fits inside DAW Bridge header */
  variant?: 'header' | 'toolbar';
  className?: string;
}

export const LocalBridgeStatusPill: React.FC<LocalBridgeStatusPillProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { isConnected, isChecking, openSetupGuide } = useLocalBridgeStatus();

  if (isConnected) {
    return (
      <button
        type="button"
        onClick={() => openSetupGuide('setup')}
        title="DAW Bridge Connected • Local Access Active — Click for connection details"
        className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-950/45 hover:bg-emerald-950/70 text-emerald-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
          variant === 'header'
            ? 'h-8 px-2 sm:px-3 text-[11px] font-semibold max-w-[160px] sm:max-w-none'
            : 'h-7 px-2.5 text-[11px] font-semibold'
        } ${className}`}
      >
        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 hidden sm:inline" />
        <span className="truncate">
          {variant === 'header' ? (
            <>
              <span className="hidden lg:inline">DAW Bridge Connected • Local Access Active</span>
              <span className="lg:hidden">Bridge Connected</span>
            </>
          ) : (
            <>
              <span className="hidden sm:inline">DAW Bridge Connected • Local Access Active</span>
              <span className="sm:hidden">Bridge Connected</span>
            </>
          )}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => openSetupGuide('download')}
      title="Web Mode • Local Bridge Required for DAW & Local Files — Click to open setup & download instructions"
      className={`inline-flex items-center gap-1.5 rounded-full border border-amber-500/45 bg-amber-950/40 hover:bg-amber-950/65 text-amber-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
        variant === 'header'
          ? 'h-8 px-2 sm:px-3 text-[11px] font-semibold max-w-[155px] sm:max-w-[260px] xl:max-w-none'
          : 'h-7 px-2.5 text-[11px] font-semibold max-w-full'
      } ${className}`}
    >
      <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
      {isChecking ? (
        <RefreshCw className="w-3.5 h-3.5 text-amber-300 animate-spin shrink-0" />
      ) : (
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 hidden sm:inline" />
      )}
      <span className="truncate">
        {variant === 'header' ? (
          <>
            <span className="hidden xl:inline">Web Mode • Local Bridge Required for DAW &amp; Local Files</span>
            <span className="hidden sm:inline xl:hidden">Web Mode • Local Bridge Needed</span>
            <span className="sm:hidden">Web Mode</span>
          </>
        ) : (
          <>
            <span className="hidden sm:inline">Web Mode • Local Bridge Required for DAW &amp; Local Files</span>
            <span className="sm:hidden">Web Mode • Bridge Required</span>
          </>
        )}
      </span>
    </button>
  );
};

interface LocalBridgeCalloutBannerProps {
  context?: 'daw' | 'vault';
  compact?: boolean;
  className?: string;
}

export const LocalBridgeCalloutBanner: React.FC<LocalBridgeCalloutBannerProps> = ({
  context = 'daw',
  compact = false,
  className = '',
}) => {
  const { isConnected, dismissed, dismissNotice, openSetupGuide } = useLocalBridgeStatus();

  if (isConnected || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border border-amber-500/35 bg-neutral-950/90 text-neutral-100 shrink-0 ${
        compact ? 'px-3 py-2.5' : 'px-3.5 py-3 sm:px-4 sm:py-3.5'
      } ${className}`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 min-w-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0 mt-0.5">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h4 className="text-xs sm:text-[13px] font-bold text-amber-100 leading-snug">
                Local Installation Required for External DAWs &amp; Local Media
              </h4>
              <span className="text-[11px] font-medium text-amber-300/90">
                · {context === 'daw' ? 'DAW Bridge Web Mode' : 'Local Media Vault Web Mode'}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-neutral-300 leading-relaxed max-w-3xl">
              Browser-only mode supports standard web playback and queue previews. To route multi-track audio to external DAWs, use low-latency audio interfaces, or access local drive vaults, install and run the ShowDrive Local Bridge.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 pl-10 md:pl-0">
          <button
            type="button"
            onClick={() => openSetupGuide('download')}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Download Local Bridge</span>
          </button>
          <button
            type="button"
            onClick={() => openSetupGuide('setup')}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>View Setup Guide</span>
          </button>
          <button
            type="button"
            onClick={dismissNotice}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-transparent hover:bg-neutral-800/80 border border-neutral-800 text-neutral-400 hover:text-neutral-100 text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500"
            aria-label="Dismiss local installation notice"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>Dismiss</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface BridgeInstallerOptions {
  createDocumentsFolder: boolean;
  installDawDrivers: boolean;
}

const SHOWDRIVE_DOCUMENTS_SUBFOLDERS = [
  'Local Media',
  'Karaoke',
  'DJ Crates',
  'Saved Stems',
  'DAW Masters',
  'Sunday Recordings',
  'OBS Recordings',
] as const;

function downloadBridgeLauncherScript(os: 'mac' | 'win', options: BridgeInstallerOptions): string {
  const isMac = os === 'mac';
  const filename = isMac
    ? 'ShowDrive-Local-Installer-macOS.command'
    : 'ShowDrive-Local-Installer-Windows.bat';

  const macLines: string[] = [
    '#!/bin/bash',
    'set -u',
    'echo "===================================================="',
    'echo "  ShowDrive Local Booth Bridge Installer (macOS)"',
    'echo "===================================================="',
    'echo ""',
    'SHOWDRIVE_DIR="$HOME/Documents/ShowDrive"',
    'mkdir -p "$SHOWDRIVE_DIR"',
  ];

  if (options.createDocumentsFolder) {
    macLines.push(
      'echo "[1/4] Creating ShowDrive workspace in $SHOWDRIVE_DIR..."',
      'mkdir -p \\',
      ...SHOWDRIVE_DOCUMENTS_SUBFOLDERS.map((sub, idx) =>
        `  "$SHOWDRIVE_DIR/${sub}"${idx < SHOWDRIVE_DOCUMENTS_SUBFOLDERS.length - 1 ? ' \\' : ''}`
      ),
      'cat << \'EOF\' > "$SHOWDRIVE_DIR/README.txt"',
      'ShowDrive Local Booth Workspace',
      '===============================',
      'Organized folders created by the ShowDrive installer:',
      '  - Local Media        : General audio/video media files',
      '  - Karaoke            : MP3+CDG / MP4 karaoke tracks',
      '  - DJ Crates          : DJ sets and crate folders',
      '  - Saved Stems        : 5-stem vocal/instrumental reductions',
      '  - DAW Masters        : Re-imported External DAW mixes',
      '  - Sunday Recordings  : Session multitracks and singer deliverables',
      '  - OBS Recordings     : Multi-cam OBS Studio captures',
      '',
      'To start the Local Bridge anytime, double-click Start-ShowDrive-Bridge.command in this folder.',
      'No npm install or Git clone is required.',
      'EOF',
      'echo "  -> Created $SHOWDRIVE_DIR and booth subfolders."',
      'echo ""'
    );
  } else {
    macLines.push(
      'echo "[1/4] Skipped media subfolders (unchecked) — keeping $SHOWDRIVE_DIR for Local Bridge."',
      'echo ""'
    );
  }

  if (options.installDawDrivers) {
    macLines.push(
      'echo "[2/4] Installing External DAW Bridge drivers (BlackHole 2ch + IAC MIDI)..."',
      'if command -v brew >/dev/null 2>&1; then',
      '  echo "  -> Installing BlackHole 2ch virtual audio loopback via Homebrew..."',
      '  brew list blackhole-2ch >/dev/null 2>&1 || brew install blackhole-2ch',
      'else',
      '  echo "  -> Homebrew not detected. Opening official BlackHole 2ch download page..."',
      '  open "https://existential.audio/blackhole/"',
      'fi',
      'echo "  -> Opening Audio MIDI Setup so you can enable IAC Driver -> Device is online (Bus 1)..."',
      'open -a "Audio MIDI Setup"',
      'cat << \'EOF\' > "$SHOWDRIVE_DIR/DAW-Bridge-Setup.txt"',
      'ShowDrive External DAW Bridge Quick Setup (macOS)',
      '=================================================',
      '1. Virtual MIDI: In Audio MIDI Setup -> Window -> Show MIDI Studio -> double-click IAC Driver -> check "Device is online".',
      '2. Virtual Audio: Select BlackHole 2ch as your DAW output or aggregate device, then pick BlackHole 2ch inside ShowDrive DAW Bridge.',
      'EOF',
      'echo ""'
    );
  } else {
    macLines.push(
      'echo "[2/4] Skipped External DAW Bridge drivers (unchecked)."',
      'echo ""'
    );
  }

  macLines.push(
    'echo "[3/4] Installing zero-dependency ShowDrive Local Bridge daemon..."',
    'cat << \'EOF\' > "$SHOWDRIVE_DIR/bridge-server.mjs"',
    'import http from "node:http";',
    'import fs from "node:fs";',
    'import path from "node:path";',
    'import os from "node:os";',
    '',
    'const PORT = 47290;',
    'const HOST = "127.0.0.1";',
    'const WORKSPACE = path.join(os.homedir(), "Documents", "ShowDrive");',
    '',
    'const server = http.createServer((req, res) => {',
    '  res.setHeader("Access-Control-Allow-Origin", "*");',
    '  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");',
    '  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");',
    '  res.setHeader("Access-Control-Allow-Private-Network", "true");',
    '  if (req.method === "OPTIONS") {',
    '    res.writeHead(204);',
    '    res.end();',
    '    return;',
    '  }',
    '  if (req.url === "/health" || req.url === "/") {',
    '    let folders = [];',
    '    try {',
    '      folders = fs.readdirSync(WORKSPACE, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);',
    '    } catch {}',
    '    res.writeHead(200, { "Content-Type": "application/json" });',
    '    res.end(JSON.stringify({ ok: true, service: "showdrive-local-bridge", version: "1.2.0", platform: process.platform, workspaceDir: WORKSPACE, folders }));',
    '    return;',
    '  }',
    '  res.writeHead(404, { "Content-Type": "application/json" });',
    '  res.end(JSON.stringify({ ok: false, error: "Not found" }));',
    '});',
    '',
    'server.on("error", (err) => {',
    '  if (err && err.code === "EADDRINUSE") {',
    '    console.log("[ShowDrive Bridge] Already running on http://127.0.0.1:" + PORT);',
    '    process.exit(0);',
    '  }',
    '  console.error("[ShowDrive Bridge] Error:", err);',
    '  process.exit(1);',
    '});',
    '',
    'server.listen(PORT, HOST, () => {',
    '  console.log("====================================================");',
    '  console.log("  ShowDrive Local Bridge ACTIVE on http://" + HOST + ":" + PORT);',
    '  console.log("  Workspace: " + WORKSPACE);',
    '  console.log("  Keep this window open while using ShowDrive in your browser.");',
    '  console.log("====================================================");',
    '});',
    'EOF',
    'cat << \'EOF\' > "$SHOWDRIVE_DIR/Start-ShowDrive-Bridge.command"',
    '#!/bin/bash',
    'cd "$HOME/Documents/ShowDrive"',
    'node "$HOME/Documents/ShowDrive/bridge-server.mjs"',
    'EOF',
    'chmod +x "$SHOWDRIVE_DIR/Start-ShowDrive-Bridge.command"',
    'echo "  -> Installed $SHOWDRIVE_DIR/bridge-server.mjs and Start-ShowDrive-Bridge.command"',
    'echo ""',
    'echo "[4/4] Starting ShowDrive Local Bridge on http://127.0.0.1:47290..."',
    'if command -v node >/dev/null 2>&1; then',
    '  node "$SHOWDRIVE_DIR/bridge-server.mjs"',
    'else',
    '  echo "Node.js 20+ was not found. Opening https://nodejs.org/ to install Node.js LTS..."',
    '  open "https://nodejs.org/"',
    '  echo "After installing Node.js, double-click $SHOWDRIVE_DIR/Start-ShowDrive-Bridge.command"',
    '  read -p "Press Enter to close..."',
    'fi'
  );

  const winLines: string[] = [
    '@echo off',
    'setlocal EnableDelayedExpansion',
    'title ShowDrive Local Booth Bridge Installer (Windows)',
    'echo ====================================================',
    'echo   ShowDrive Local Booth Bridge Installer (Windows)',
    'echo ====================================================',
    'echo.',
    'set "SHOWDRIVE_DIR=%USERPROFILE%\\Documents\\ShowDrive"',
    'if not exist "%SHOWDRIVE_DIR%" mkdir "%SHOWDRIVE_DIR%"',
  ];

  if (options.createDocumentsFolder) {
    winLines.push(
      'echo [1/4] Creating ShowDrive workspace in "%SHOWDRIVE_DIR%"...',
      ...SHOWDRIVE_DOCUMENTS_SUBFOLDERS.map(
        (sub) => `if not exist "%SHOWDRIVE_DIR%\\${sub}" mkdir "%SHOWDRIVE_DIR%\\${sub}"`
      ),
      '(',
      '  echo ShowDrive Local Booth Workspace',
      '  echo ===============================',
      '  echo Organized folders created by the ShowDrive installer:',
      '  echo   - Local Media        : General audio/video media files',
      '  echo   - Karaoke            : MP3+CDG / MP4 karaoke tracks',
      '  echo   - DJ Crates          : DJ sets and crate folders',
      '  echo   - Saved Stems        : 5-stem vocal/instrumental reductions',
      '  echo   - DAW Masters        : Re-imported External DAW mixes',
      '  echo   - Sunday Recordings  : Session multitracks and singer deliverables',
      '  echo   - OBS Recordings     : Multi-cam OBS Studio captures',
      '  echo.',
      '  echo To start the Local Bridge anytime, double-click Start-ShowDrive-Bridge.bat in this folder.',
      '  echo No npm install or Git clone is required.',
      ') > "%SHOWDRIVE_DIR%\\README.txt"',
      'echo   -^> Created "%SHOWDRIVE_DIR%" and booth subfolders.',
      'echo.'
    );
  } else {
    winLines.push(
      'echo [1/4] Skipped media subfolders (unchecked) — keeping "%SHOWDRIVE_DIR%" for Local Bridge.',
      'echo.'
    );
  }

  if (options.installDawDrivers) {
    winLines.push(
      'echo [2/4] Installing External DAW Bridge drivers (VB-Cable + loopMIDI)...',
      'where winget >nul 2>nul',
      'if %errorlevel%==0 (',
      '  echo   -^> Installing VB-Audio Virtual Cable via winget...',
      '  winget install --id VB-Audio.VBCable -e --accept-package-agreements --accept-source-agreements',
      '  if !errorlevel! neq 0 (',
      '    echo   -^> Opening official VB-Cable download page for manual setup...',
      '    start "" "https://vb-audio.com/Cable/"',
      '  )',
      '  echo   -^> Installing loopMIDI virtual MIDI port driver via winget...',
      '  winget install --id TobiasErichsen.loopMIDI -e --accept-package-agreements --accept-source-agreements',
      '  if !errorlevel! neq 0 (',
      '    echo   -^> Opening official loopMIDI download page for manual setup...',
      '    start "" "https://www.tobias-erichsen.de/software/loopmidi.html"',
      '  )',
      ') else (',
      '  echo   -^> winget not found. Opening official VB-Cable and loopMIDI download pages...',
      '  start "" "https://vb-audio.com/Cable/"',
      '  start "" "https://www.tobias-erichsen.de/software/loopmidi.html"',
      ')',
      '(',
      '  echo ShowDrive External DAW Bridge Quick Setup (Windows)',
      '  echo ===================================================',
      '  echo 1. Open loopMIDI and create a virtual port named "ShowDrive Transport".',
      '  echo 2. Reboot once if prompted by VB-Cable so "CABLE Input / CABLE Output" appears in Windows Audio.',
      '  echo 3. Select those MIDI and Audio loopback devices in ShowDrive DAW Bridge and your DAW.',
      ') > "%SHOWDRIVE_DIR%\\DAW-Bridge-Setup.txt"',
      'echo.'
    );
  } else {
    winLines.push(
      'echo [2/4] Skipped External DAW Bridge drivers (unchecked).',
      'echo.'
    );
  }

  const bridgeServerJs = [
    'import http from "node:http";',
    'import fs from "node:fs";',
    'import path from "node:path";',
    'import os from "node:os";',
    '',
    'const PORT = 47290;',
    'const HOST = "127.0.0.1";',
    'const WORKSPACE = path.join(os.homedir(), "Documents", "ShowDrive");',
    '',
    'const server = http.createServer((req, res) => {',
    '  res.setHeader("Access-Control-Allow-Origin", "*");',
    '  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");',
    '  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");',
    '  res.setHeader("Access-Control-Allow-Private-Network", "true");',
    '  if (req.method === "OPTIONS") {',
    '    res.writeHead(204);',
    '    res.end();',
    '    return;',
    '  }',
    '  if (req.url === "/health" || req.url === "/") {',
    '    let folders = [];',
    '    try {',
    '      folders = fs.readdirSync(WORKSPACE, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);',
    '    } catch {}',
    '    res.writeHead(200, { "Content-Type": "application/json" });',
    '    res.end(JSON.stringify({ ok: true, service: "showdrive-local-bridge", version: "1.2.0", platform: process.platform, workspaceDir: WORKSPACE, folders }));',
    '    return;',
    '  }',
    '  res.writeHead(404, { "Content-Type": "application/json" });',
    '  res.end(JSON.stringify({ ok: false, error: "Not found" }));',
    '});',
    '',
    'server.on("error", (err) => {',
    '  if (err && err.code === "EADDRINUSE") {',
    '    console.log("[ShowDrive Bridge] Already running on http://127.0.0.1:" + PORT);',
    '    process.exit(0);',
    '  }',
    '  console.error("[ShowDrive Bridge] Error:", err);',
    '  process.exit(1);',
    '});',
    '',
    'server.listen(PORT, HOST, () => {',
    '  console.log("====================================================");',
    '  console.log("  ShowDrive Local Bridge ACTIVE on http://" + HOST + ":" + PORT);',
    '  console.log("  Workspace: " + WORKSPACE);',
    '  console.log("  Return to ShowDrive in your browser and click Check Connection.");',
    '  console.log("  Keep this window open while using DAW Bridge or Local Media.");',
    '  console.log("====================================================");',
    '});',
  ].join('\n');

  const winFallbackPs1 = [
    '$port = 47290',
    '$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)',
    '$listener.Start()',
    'Write-Host "===================================================="',
    'Write-Host "  ShowDrive Local Bridge ACTIVE on http://127.0.0.1:$port"',
    'Write-Host "  Return to ShowDrive in your browser and click Check Connection."',
    'Write-Host "  Keep this window open while using ShowDrive."',
    'Write-Host "===================================================="',
    'while ($true) {',
    '  $client = $listener.AcceptTcpClient()',
    '  try {',
    '    $stream = $client.GetStream()',
    '    $reader = [System.IO.StreamReader]::new($stream)',
    '    $reqLine = $reader.ReadLine()',
    '    while ($true) {',
    '      $h = $reader.ReadLine()',
    '      if ([string]::IsNullOrEmpty($h)) { break }',
    '    }',
    '    $body = \'{"ok":true,"service":"showdrive-local-bridge","version":"1.2.0","platform":"win32"}\'',
    '    if ($reqLine -like "OPTIONS *") {',
    '      $resp = "HTTP/1.1 204 No Content`r`nAccess-Control-Allow-Origin: *`r`nAccess-Control-Allow-Methods: GET, POST, OPTIONS`r`nAccess-Control-Allow-Headers: Content-Type, Authorization`r`nAccess-Control-Allow-Private-Network: true`r`nConnection: close`r`n`r`n"',
    '    } else {',
    '      $len = [System.Text.Encoding]::UTF8.GetByteCount($body)',
    '      $resp = "HTTP/1.1 200 OK`r`nContent-Type: application/json`r`nContent-Length: $len`r`nAccess-Control-Allow-Origin: *`r`nAccess-Control-Allow-Private-Network: true`r`nConnection: close`r`n`r`n$body"',
    '    }',
    '    $bytes = [System.Text.Encoding]::UTF8.GetBytes($resp)',
    '    $stream.Write($bytes, 0, $bytes.Length)',
    '    $stream.Flush()',
    '  } catch {} finally { $client.Close() }',
    '}',
  ].join('\r\n');

  const winStartBridgeBat = [
    '@echo off',
    'title ShowDrive Local Bridge (127.0.0.1:47290)',
    'where node >nul 2>nul',
    'if %errorlevel%==0 (',
    '  node "%USERPROFILE%\\Documents\\ShowDrive\\bridge-server.mjs"',
    ') else (',
    '  powershell -NoProfile -ExecutionPolicy Bypass -File "%USERPROFILE%\\Documents\\ShowDrive\\bridge-fallback.ps1"',
    ')',
    'pause',
  ].join('\r\n');

  const bridgeJsB64 = btoa(bridgeServerJs);
  const ps1B64 = btoa(winFallbackPs1);
  const startBatB64 = btoa(winStartBridgeBat);

  // Decode self-contained bridge files cleanly via built-in PowerShell (zero npm install / zero package.json!)
  winLines.push(
    'echo [3/4] Installing zero-dependency ShowDrive Local Bridge daemon (no npm install required)...',
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllBytes('%SHOWDRIVE_DIR%\\bridge-server.mjs', [Convert]::FromBase64String('${bridgeJsB64}'))"`,
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllBytes('%SHOWDRIVE_DIR%\\bridge-fallback.ps1', [Convert]::FromBase64String('${ps1B64}'))"`,
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllBytes('%SHOWDRIVE_DIR%\\Start-ShowDrive-Bridge.bat', [Convert]::FromBase64String('${startBatB64}'))"`,
    'echo   -^> Installed "%SHOWDRIVE_DIR%\\bridge-server.mjs" and "Start-ShowDrive-Bridge.bat".',
    'echo.',
    'echo [4/4] Starting ShowDrive Local Bridge on http://127.0.0.1:47290...',
    'where node >nul 2>nul',
    'if %errorlevel%==0 (',
    '  node "%SHOWDRIVE_DIR%\\bridge-server.mjs"',
    ') else (',
    '  echo   -^> Node.js not found — starting built-in Windows PowerShell bridge...',
    '  powershell -NoProfile -ExecutionPolicy Bypass -File "%SHOWDRIVE_DIR%\\bridge-fallback.ps1"',
    ')',
    'pause'
  );

  const content = isMac ? macLines.join('\n') : winLines.join('\r\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

interface LocalBridgeSetupModalProps {
  currentSubscription?: HostSubscriptionStatus | null;
  userEmail?: string | null;
  onOpenSubscriptionModal?: () => void;
}

export const LocalBridgeSetupModal: React.FC<LocalBridgeSetupModalProps> = ({
  currentSubscription,
  userEmail,
  onOpenSubscriptionModal,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeOs, setActiveOs] = useState<'mac' | 'win'>(() => {
    if (typeof navigator !== 'undefined' && /win/i.test(navigator.platform || navigator.userAgent)) {
      return 'win';
    }
    return 'mac';
  });
  const isFreeTrial =
    Boolean(currentSubscription?.active && !currentSubscription?.isExpired && currentSubscription?.tier === 'free_trial');
  const hasFullPaidPlan = hasDawBridgeAccess(currentSubscription, userEmail) && !isFreeTrial;
  const [createDocumentsFolder, setCreateDocumentsFolder] = useState(true);
  const [installDawDrivers, setInstallDawDrivers] = useState<boolean>(true);
  const [lastDownloadedSummary, setLastDownloadedSummary] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [lastProbeMessage, setLastProbeMessage] = useState<string | null>(null);
  const { isConnected, isChecking, dismissed, bridgeVersion, recheck, restoreNotice } =
    useLocalBridgeStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    return subscribeToOpenLocalBridgeGuide(() => {
      setLastProbeMessage(null);
      setLastDownloadedSummary(null);
      setIsOpen(true);
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  if (!isOpen) return null;

  const localRunCommand =
    activeOs === 'win'
      ? 'node "%USERPROFILE%\\Documents\\ShowDrive\\bridge-server.mjs"'
      : 'node "$HOME/Documents/ShowDrive/bridge-server.mjs"';

  const handleDownloadInstaller = () => {
    const filename = downloadBridgeLauncherScript(activeOs, {
      createDocumentsFolder,
      installDawDrivers,
    });
    const parts: string[] = [];
    if (createDocumentsFolder) {
      parts.push(activeOs === 'mac' ? '~/Documents/ShowDrive folder' : 'Documents\\ShowDrive folder');
    }
    if (installDawDrivers) {
      parts.push(activeOs === 'mac' ? 'BlackHole 2ch & IAC MIDI' : 'VB-Cable & loopMIDI');
    }
    setLastDownloadedSummary(
      `Downloaded ${filename}${parts.length > 0 ? ` — configured to install: ${parts.join(' + ')}.` : '.'}`
    );
  };

  const handleCopyCommand = () => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(localRunCommand);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    }
  };

  const handleRecheck = async () => {
    setLastProbeMessage(null);
    const result = await recheck();
    if (result.state === 'connected') {
      setLastProbeMessage('ShowDrive Local Bridge detected and active.');
    } else {
      setLastProbeMessage(
        'No local bridge detected on 127.0.0.1:47290 yet. Start the local ShowDrive runner, then click Check Connection again.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={() => setIsOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="local-bridge-modal-title"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-neutral-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="local-bridge-modal-title"
                className="text-base sm:text-lg font-bold text-white leading-tight"
              >
                ShowDrive Local Bridge &amp; Desktop Installer
              </h2>
              <span
                className={`text-xs font-semibold ${
                  isConnected ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                · {isConnected ? `Connected${bridgeVersion ? ` (${bridgeVersion})` : ''}` : 'Web Mode'}
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              Automatically creates your Documents\ShowDrive workspace and installs virtual MIDI &amp; audio loopback drivers (included in the 14-day free trial).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors cursor-pointer shrink-0"
            aria-label="Close setup guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5">
          {/* Live Status Row */}
          <div
            className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isConnected
                ? 'border-emerald-500/35 bg-emerald-950/25'
                : 'border-amber-500/35 bg-amber-950/20'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {isConnected ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className={`text-xs font-bold ${isConnected ? 'text-emerald-200' : 'text-amber-200'}`}>
                  {isConnected
                    ? 'DAW Bridge Connected • Local Access Active'
                    : 'Web Mode • Local Bridge Required for DAW & Local Files'}
                </div>
                <p className="text-[11px] text-neutral-300 mt-0.5">
                  {lastProbeMessage ||
                    (isConnected
                      ? 'Low-latency local audio routing, MIDI clock sync, and drive vaults are ready.'
                      : 'Currently running in browser-only preview mode. Run the local installer below to set up folders and drivers.')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleRecheck()}
              disabled={isChecking}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isChecking ? 'animate-spin' : ''}`} />
              <span>{isChecking ? 'Checking…' : 'Check Connection'}</span>
            </button>
          </div>

          {/* OS Selector + Install Components + Download Actions */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-neutral-200 flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5 text-cyan-400" />
                <span>1. Choose OS &amp; Automatic Install Components</span>
              </h3>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-neutral-900 border border-neutral-800">
                <button
                  type="button"
                  onClick={() => setActiveOs('win')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    activeOs === 'win'
                      ? 'bg-neutral-800 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Windows
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOs('mac')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    activeOs === 'mac'
                      ? 'bg-neutral-800 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  macOS
                </button>
              </div>
            </div>

            {/* Installer Checkboxes — Both Automatic & Unlocked for All Users (Including 14-Day Free Trial) */}
            <div className="rounded-xl border border-neutral-800 bg-neutral-900/45 divide-y divide-neutral-800/80 overflow-hidden">
              {/* Checkbox 1: Documents/ShowDrive folder */}
              <label className="flex items-start gap-3 p-3.5 cursor-pointer hover:bg-neutral-900/70 transition-colors">
                <input
                  type="checkbox"
                  checked={createDocumentsFolder}
                  onChange={(e) => setCreateDocumentsFolder(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-600 bg-neutral-950 text-cyan-400 accent-cyan-400 cursor-pointer shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                      <FolderPlus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      Create ShowDrive Documents Folder
                    </span>
                    <code className="text-[11px] font-mono text-cyan-300/90 bg-neutral-950 px-1.5 py-0.5 rounded border border-neutral-800">
                      {activeOs === 'mac' ? '~/Documents/ShowDrive' : '%USERPROFILE%\\Documents\\ShowDrive'}
                    </code>
                  </div>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    Automatically creates organized local folders on install: Local Media, Karaoke, DJ Crates, Saved Stems, DAW Masters, and Sunday Recordings.
                  </p>
                </div>
              </label>

              {/* Checkbox 2: Automatic DAW Bridge MIDI + VB-Cable / BlackHole drivers */}
              <div className="p-3.5 hover:bg-neutral-900/70 transition-colors">
                <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={installDawDrivers}
                    onChange={(e) => setInstallDawDrivers(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-neutral-600 bg-neutral-950 accent-amber-400 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                        <Cable className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>
                          {activeOs === 'win'
                            ? 'Install DAW Bridge Drivers (loopMIDI Virtual MIDI + VB-Cable)'
                            : 'Install DAW Bridge Drivers (BlackHole 2ch + IAC MIDI Setup)'}
                        </span>
                      </span>
                      <span className="text-[11px] font-medium text-emerald-300">
                        · Included Automatically in 14-Day Trial
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      {activeOs === 'win'
                        ? 'Automatically installs loopMIDI for virtual MIDI transport sync and VB-Audio Virtual Cable for low-latency DAW loopback audio.'
                        : 'Automatically installs BlackHole 2ch audio loopback via Homebrew and launches Audio MIDI Setup to enable IAC Driver Bus 1.'}
                    </p>
                  </div>
                </label>

                {!hasFullPaidPlan && (
                  <div className="mt-2.5 pl-7 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-neutral-400">
                    <span>
                      Live MIDI/VB-Cable routing &amp; free booth tools stay unlocked for your full 2-week trial. Song &amp; video recording exports include free trial limits—pay cost-of-use or subscribe when the limit is up, or leave just that part locked.
                    </span>
                    {onOpenSubscriptionModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onOpenSubscriptionModal();
                        }}
                        className="text-amber-300 hover:text-amber-200 font-semibold underline underline-offset-2 whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                      >
                        View Trial Limits &amp; Plans
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadInstaller}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>
                  Download {activeOs === 'mac' ? 'macOS Installer (.command)' : 'Windows Installer (.bat)'}
                </span>
              </button>

              {isInstallable && !isInstalled && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MonitorDown className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Install Desktop App (Chrome/Edge)</span>
                </button>
              )}
            </div>

            {lastDownloadedSummary && (
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-[11px] text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>{lastDownloadedSummary}</span>
              </div>
            )}
          </div>

          {/* Setup Steps */}
          <div className="space-y-2.5 pt-2 border-t border-neutral-800">
            <h3 className="text-xs font-bold text-neutral-200">
              2. Booth Audio, DAW &amp; Local Drive Reference ({activeOs === 'mac' ? 'macOS' : 'Windows'})
            </h3>

            <div className="divide-y divide-neutral-800/80 rounded-xl border border-neutral-800 bg-neutral-900/40">
              <div className="p-3 flex items-start gap-3">
                <Cable className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs space-y-0.5">
                  <div className="font-semibold text-white">External DAW Transport &amp; Audio Loopback</div>
                  <p className="text-neutral-400 leading-relaxed">
                    {activeOs === 'mac'
                      ? 'Enable IAC Driver Bus 1 in Audio MIDI Setup for MMC/MIDI Clock sync, and install BlackHole 2ch (or Rogue Amoeba Loopback) to route stereo mixes from Ableton, Logic Pro, Pro Tools, or REAPER.'
                      : 'Install loopMIDI for virtual MIDI transport sync and VB-Cable, VoiceMeeter, or ReaRoute ASIO to route low-latency stereo audio between your DAW and ShowDrive.'}
                  </p>
                </div>
              </div>

              <div className="p-3 flex items-start gap-3">
                <HardDrive className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs space-y-0.5">
                  <div className="font-semibold text-white">Local Drive Media Vaults (50,000+ Tracks)</div>
                  <p className="text-neutral-400 leading-relaxed">
                    Point Local Media Vault to your newly created <code className="text-neutral-300 font-mono">Documents/ShowDrive</code> workspace or any external USB/SSD karaoke drive via desktop Chrome/Edge.
                  </p>
                </div>
              </div>

              <div className="p-3 flex items-start gap-3">
                <Terminal className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 text-xs space-y-1.5">
                  <div className="font-semibold text-white">
                    Start Local Bridge Anytime (Zero <code className="font-mono text-emerald-300">npm install</code> Required)
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    The installer above writes a self-contained bridge directly into <code className="text-neutral-300 font-mono">Documents/ShowDrive</code> and starts <code className="text-cyan-300 font-mono">127.0.0.1:47290</code> automatically—no Git clone or <code className="text-neutral-300 font-mono">package.json</code> needed.
                  </p>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 font-mono text-[11px] text-neutral-200">
                    <span className="truncate">{localRunCommand}</span>
                    <button
                      type="button"
                      onClick={handleCopyCommand}
                      className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedCmd ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            {dismissed && !isConnected && (
              <button
                type="button"
                onClick={() => {
                  restoreNotice();
                  setIsOpen(false);
                }}
                className="text-xs text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
              >
                Re-show in-panel notice banners
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="min-h-[36px] px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
