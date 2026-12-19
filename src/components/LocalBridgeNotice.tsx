import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  X,
  Laptop,
  Cable,
  HardDrive,
  Terminal,
  Copy,
  Check,
  MonitorDown,
  FolderPlus,
  Play,
  Sparkles,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react';
import {
  startWaitingForBridgeInstall,
  stopBridgeAutoPolling,
  subscribeToOpenLocalBridgeGuide,
  useLocalBridgeStatus,
} from '../utils/integrations/localBridgeStatus';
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
  const { isConnected, isChecking, isLaunching, installedBefore, launchBridge, openSetupGuide } =
    useLocalBridgeStatus();

  if (isConnected) {
    return (
      <button
        type="button"
        onClick={() => openSetupGuide('setup')}
        title="Local Helper Running • Open Recording Studio → 4. External DAW Bridge to link your DAW MIDI & audio"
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
              <span className="hidden lg:inline">Local Helper Active</span>
              <span className="lg:hidden">Helper Active</span>
            </>
          ) : (
            <>
              <span className="hidden sm:inline">Local Helper Active</span>
              <span className="sm:hidden">Helper Active</span>
            </>
          )}
        </span>
      </button>
    );
  }

  if (isLaunching) {
    return (
      <button
        type="button"
        onClick={() => openSetupGuide('download')}
        title="Starting ShowDrive DAW Bridge silently in the background..."
        className={`inline-flex items-center gap-1.5 rounded-full border border-cyan-500/45 bg-cyan-950/45 text-cyan-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          variant === 'header' ? 'h-8 px-2.5 sm:px-3 text-[11px] font-semibold' : 'h-7 px-2.5 text-[11px] font-semibold'
        } ${className}`}
      >
        <RefreshCw className="w-3.5 h-3.5 text-cyan-300 animate-spin shrink-0" />
        <span className="truncate">Starting DAW Bridge…</span>
      </button>
    );
  }

  const handlePillClick = async () => {
    if (installedBefore) {
      const res = await launchBridge();
      if (res.state !== 'connected') {
        openSetupGuide('download');
      }
    } else {
      openSetupGuide('download');
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handlePillClick()}
      title={
        installedBefore
          ? 'Click to silently launch the ShowDrive DAW Bridge in the background'
          : 'Set up ShowDrive DAW Bridge for external DAWs & local music drives'
      }
      className={`inline-flex items-center gap-1.5 rounded-full border border-amber-500/45 bg-amber-950/40 hover:bg-amber-950/65 text-amber-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
        variant === 'header'
          ? 'h-8 px-2 sm:px-3 text-[11px] font-semibold max-w-[165px] sm:max-w-[260px] xl:max-w-none'
          : 'h-7 px-2.5 text-[11px] font-semibold max-w-full'
      } ${className}`}
    >
      <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
      {isChecking ? (
        <RefreshCw className="w-3.5 h-3.5 text-amber-300 animate-spin shrink-0" />
      ) : (
        <Play className="w-3 h-3 text-amber-400 shrink-0 hidden sm:inline" />
      )}
      <span className="truncate">
        {variant === 'header' ? (
          <>
            <span className="hidden xl:inline">
              {installedBefore ? 'Launch DAW Bridge' : 'DAW Bridge • One-Time Setup'}
            </span>
            <span className="hidden sm:inline xl:hidden">
              {installedBefore ? 'Launch Bridge' : 'DAW Bridge Setup'}
            </span>
            <span className="sm:hidden">DAW Bridge</span>
          </>
        ) : (
          <>
            <span className="hidden sm:inline">
              {installedBefore ? 'Launch DAW Bridge' : 'Set Up DAW Bridge'}
            </span>
            <span className="sm:hidden">DAW Bridge</span>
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
  const { isConnected, isLaunching, dismissed, dismissNotice, launchBridge, openSetupGuide } =
    useLocalBridgeStatus();

  if (isConnected || dismissed) return null;

  const handleQuickLaunch = async () => {
    const res = await launchBridge();
    if (res.state !== 'connected') {
      openSetupGuide('download');
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border border-cyan-500/30 bg-neutral-950/90 text-neutral-100 shrink-0 ${
        compact ? 'px-3 py-2.5' : 'px-3.5 py-3 sm:px-4 sm:py-3.5'
      } ${className}`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 min-w-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center shrink-0 mt-0.5">
            <Cable className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h4 className="text-xs sm:text-[13px] font-bold text-white leading-snug">
                {context === 'daw'
                  ? 'Connect Your External DAW Silently in the Background'
                  : 'Connect Your Local Music & Karaoke Drives'}
              </h4>
            </div>
            <p className="text-[11px] sm:text-xs text-neutral-300 leading-relaxed max-w-3xl">
              After a quick one-time setup, ShowDrive Bridge runs completely hidden in the background and starts automatically whenever you turn on your computer—no extra windows to keep open.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 pl-10 md:pl-0">
          <button
            type="button"
            disabled={isLaunching}
            onClick={() => void handleQuickLaunch()}
            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-neutral-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            {isLaunching ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Play className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{isLaunching ? 'Starting Silently…' : 'Launch DAW Bridge'}</span>
          </button>
          <button
            type="button"
            onClick={() => openSetupGuide('download')}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Download className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>First-Time Setup</span>
          </button>
          <button
            type="button"
            onClick={dismissNotice}
            className="min-h-[36px] px-2 py-1.5 rounded-lg bg-transparent hover:bg-neutral-800/80 border border-neutral-800 text-neutral-400 hover:text-neutral-100 text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            aria-label="Dismiss local bridge notice"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface BridgeInstallerOptions {
  createDocumentsFolder: boolean;
  installDawDrivers: boolean;
  autoStartOnLogin: boolean;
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

function buildBridgeServerJs(): string {
  return [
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
    '    res.end(JSON.stringify({ ok: true, service: "showdrive-local-bridge", version: "2.0.0", mode: "silent-background", platform: process.platform, workspaceDir: WORKSPACE, folders }));',
    '    return;',
    '  }',
    '  res.writeHead(404, { "Content-Type": "application/json" });',
    '  res.end(JSON.stringify({ ok: false, error: "Not found" }));',
    '});',
    '',
    'server.on("error", (err) => {',
    '  if (err && err.code === "EADDRINUSE") {',
    '    process.exit(0);',
    '  }',
    '  process.exit(1);',
    '});',
    '',
    'server.listen(PORT, HOST);',
  ].join('\n');
}

function downloadBridgeLauncherScript(os: 'mac' | 'win', options: BridgeInstallerOptions): string {
  const isMac = os === 'mac';
  const filename = isMac
    ? 'ShowDrive-Bridge-Setup-macOS.command'
    : 'ShowDrive-Bridge-Setup-Windows.bat';

  const bridgeServerJs = buildBridgeServerJs();

  // --- macOS ONE-TIME SILENT BACKGROUND SETUP ---
  const macLines: string[] = [
    '#!/bin/bash',
    'set -u',
    'echo "===================================================="',
    'echo "  ShowDrive DAW Bridge — One-Time Setup (macOS)"',
    'echo "===================================================="',
    'echo ""',
    'SHOWDRIVE_DIR="$HOME/Documents/ShowDrive"',
    'mkdir -p "$SHOWDRIVE_DIR"',
  ];

  if (options.createDocumentsFolder) {
    macLines.push(
      'echo "[1/4] Creating ShowDrive workspace folders..."',
      'mkdir -p \\',
      ...SHOWDRIVE_DOCUMENTS_SUBFOLDERS.map((sub, idx) =>
        `  "$SHOWDRIVE_DIR/${sub}"${idx < SHOWDRIVE_DOCUMENTS_SUBFOLDERS.length - 1 ? ' \\' : ''}`
      ),
      'echo "  -> Ready: $SHOWDRIVE_DIR"'
    );
  } else {
    macLines.push('echo "[1/4] Keeping existing ShowDrive folder."');
  }

  if (options.installDawDrivers) {
    macLines.push(
      'echo "[2/4] Setting up virtual audio & MIDI drivers (BlackHole 2ch + IAC MIDI)..."',
      'if command -v brew >/dev/null 2>&1; then',
      '  brew list blackhole-2ch >/dev/null 2>&1 || brew install blackhole-2ch',
      'else',
      '  open "https://existential.audio/blackhole/"',
      'fi',
      'open -a "Audio MIDI Setup" >/dev/null 2>&1 || true'
    );
  } else {
    macLines.push('echo "[2/4] Skipped driver install (unchecked)."');
  }

  macLines.push(
    'echo "[3/4] Installing silent background DAW Bridge service..."',
    'cat << \'EOF\' > "$SHOWDRIVE_DIR/bridge-server.mjs"',
    bridgeServerJs,
    'EOF',
    'cat << \'EOF\' > "$SHOWDRIVE_DIR/launch-bridge-silent.sh"',
    '#!/bin/bash',
    '# Silent background launcher (ignores any URL arguments for safety)',
    'if curl -fsS --max-time 1 http://127.0.0.1:47290/health >/dev/null 2>&1; then',
    '  exit 0',
    'fi',
    'NODE_BIN="$(command -v node || echo /usr/local/bin/node)"',
    'if [ ! -x "$NODE_BIN" ] && [ -x "/opt/homebrew/bin/node" ]; then NODE_BIN="/opt/homebrew/bin/node"; fi',
    'if [ -x "$NODE_BIN" ]; then',
    '  nohup "$NODE_BIN" "$HOME/Documents/ShowDrive/bridge-server.mjs" >/dev/null 2>&1 &',
    'fi',
    'EOF',
    'chmod +x "$SHOWDRIVE_DIR/launch-bridge-silent.sh"',
    '',
    '# Register lightweight macOS helper app for 1-click showdrive-bridge://start launches (ignores args)',
    'HELPER_APP="$HOME/Applications/ShowDriveBridgeHelper.app"',
    'mkdir -p "$HELPER_APP/Contents/MacOS"',
    'cat << \'EOF\' > "$HELPER_APP/Contents/Info.plist"',
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0"><dict>',
    '  <key>CFBundleName</key><string>ShowDriveBridgeHelper</string>',
    '  <key>CFBundleIdentifier</key><string>ca.showdrive.bridge.helper</string>',
    '  <key>CFBundleExecutable</key><string>ShowDriveBridgeHelper</string>',
    '  <key>CFBundlePackageType</key><string>APPL</string>',
    '  <key>LSUIElement</key><true/>',
    '  <key>CFBundleURLTypes</key><array><dict>',
    '    <key>CFBundleURLName</key><string>ShowDrive Bridge Protocol</string>',
    '    <key>CFBundleURLSchemes</key><array><string>showdrive-bridge</string></array>',
    '  </dict></array>',
    '</dict></plist>',
    'EOF',
    'cat << \'EOF\' > "$HELPER_APP/Contents/MacOS/ShowDriveBridgeHelper"',
    '#!/bin/bash',
    '"$HOME/Documents/ShowDrive/launch-bridge-silent.sh" >/dev/null 2>&1 &',
    'EOF',
    'chmod +x "$HELPER_APP/Contents/MacOS/ShowDriveBridgeHelper"',
    '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$HELPER_APP" >/dev/null 2>&1 || true'
  );

  if (options.autoStartOnLogin) {
    macLines.push(
      'mkdir -p "$HOME/Library/LaunchAgents"',
      'NODE_BIN="$(command -v node || echo /opt/homebrew/bin/node)"',
      'if [ ! -x "$NODE_BIN" ] && [ -x "/usr/local/bin/node" ]; then NODE_BIN="/usr/local/bin/node"; fi',
      'cat << EOF > "$HOME/Library/LaunchAgents/ca.showdrive.bridge.plist"',
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0"><dict>',
      '  <key>Label</key><string>ca.showdrive.bridge</string>',
      '  <key>ProgramArguments</key><array><string>$NODE_BIN</string><string>$SHOWDRIVE_DIR/bridge-server.mjs</string></array>',
      '  <key>RunAtLoad</key><true/>',
      '  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>',
      '  <key>StandardOutPath</key><string>/dev/null</string>',
      '  <key>StandardErrorPath</key><string>/dev/null</string>',
      '</dict></plist>',
      'EOF',
      'launchctl unload "$HOME/Library/LaunchAgents/ca.showdrive.bridge.plist" >/dev/null 2>&1 || true',
      'launchctl load -w "$HOME/Library/LaunchAgents/ca.showdrive.bridge.plist" >/dev/null 2>&1 || true'
    );
  }

  macLines.push(
    'echo "[4/4] Starting ShowDrive DAW Bridge silently in the background..."',
    'if command -v node >/dev/null 2>&1 || [ -x "/opt/homebrew/bin/node" ] || [ -x "/usr/local/bin/node" ]; then',
    '  "$SHOWDRIVE_DIR/launch-bridge-silent.sh"',
    '  echo ""',
    '  echo "All set! ShowDrive DAW Bridge is running silently in the background."',
    '  echo "Return to your browser — ShowDrive will connect automatically."',
    '  sleep 2',
    '  exit 0',
    'else',
    '  echo "One quick step: Install Node.js LTS from https://nodejs.org/ and re-run this setup."',
    '  open "https://nodejs.org/"',
    '  read -p "Press Enter to close..."',
    'fi'
  );

  // --- WINDOWS ONE-TIME SILENT BACKGROUND SETUP ---
  const winFallbackPs1 = [
    '$port = 47290',
    'try {',
    '  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)',
    '  $listener.Start()',
    '} catch {',
    '  exit 0',
    '}',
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
    '    $body = \'{"ok":true,"service":"showdrive-local-bridge","version":"2.0.0","mode":"silent-background","platform":"win32"}\'',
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

  // 100% invisible Windows background launcher (WindowStyle = 0 — no black terminal window ever!)
  const winSilentVbs = [
    'Set WshShell = CreateObject("WScript.Shell")',
    'Set fso = CreateObject("Scripting.FileSystemObject")',
    'dir = WshShell.ExpandEnvironmentStrings("%USERPROFILE%\\Documents\\ShowDrive")',
    'rc = WshShell.Run("cmd /c where node >nul 2>nul", 0, True)',
    'If rc = 0 Then',
    '  WshShell.Run "node """ & dir & "\\bridge-server.mjs""", 0, False',
    'Else',
    '  WshShell.Run "powershell.exe -WindowStyle Hidden -NoProfile -ExecutionPolicy Bypass -File """ & dir & "\\bridge-fallback.ps1""", 0, False',
    'End If',
  ].join('\r\n');

  const winStopBat = [
    '@echo off',
    'echo Stopping ShowDrive Background Bridge...',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort 47290 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"',
    'echo Stopped.',
    'timeout /t 2 /nobreak >nul',
  ].join('\r\n');

  const bridgeJsB64 = btoa(bridgeServerJs);
  const ps1B64 = btoa(winFallbackPs1);
  const vbsB64 = btoa(winSilentVbs);
  const stopBatB64 = btoa(winStopBat);

  const winLines: string[] = [
    '@echo off',
    'setlocal EnableDelayedExpansion',
    'title ShowDrive DAW Bridge — One-Time Setup',
    'echo ====================================================',
    'echo   ShowDrive DAW Bridge — One-Time Setup (Windows)',
    'echo ====================================================',
    'echo.',
    'set "SHOWDRIVE_DIR=%USERPROFILE%\\Documents\\ShowDrive"',
    'if not exist "%SHOWDRIVE_DIR%" mkdir "%SHOWDRIVE_DIR%"',
  ];

  if (options.createDocumentsFolder) {
    winLines.push(
      'echo [1/4] Creating ShowDrive workspace folders...',
      ...SHOWDRIVE_DOCUMENTS_SUBFOLDERS.map(
        (sub) => `if not exist "%SHOWDRIVE_DIR%\\${sub}" mkdir "%SHOWDRIVE_DIR%\\${sub}"`
      ),
      'echo   -^> Ready: %SHOWDRIVE_DIR%'
    );
  } else {
    winLines.push('echo [1/4] Keeping existing ShowDrive folder.');
  }

  if (options.installDawDrivers) {
    winLines.push(
      'echo [2/4] Setting up virtual audio ^& MIDI drivers (VB-Cable + loopMIDI)...',
      'where winget >nul 2>nul',
      'if %errorlevel%==0 (',
      '  winget install --id VB-Audio.VBCable -e --accept-package-agreements --accept-source-agreements >nul 2>nul',
      '  winget install --id TobiasErichsen.loopMIDI -e --accept-package-agreements --accept-source-agreements >nul 2>nul',
      ') else (',
      '  start "" "https://vb-audio.com/Cable/"',
      '  start "" "https://www.tobias-erichsen.de/software/loopmidi.html"',
      ')'
    );
  } else {
    winLines.push('echo [2/4] Skipped driver install (unchecked).');
  }

  winLines.push(
    'echo [3/4] Installing silent background service ^& 1-click browser launcher...',
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllBytes('%SHOWDRIVE_DIR%\\bridge-server.mjs', [Convert]::FromBase64String('${bridgeJsB64}'))"`,
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllBytes('%SHOWDRIVE_DIR%\\bridge-fallback.ps1', [Convert]::FromBase64String('${ps1B64}'))"`,
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllBytes('%SHOWDRIVE_DIR%\\launch-bridge-silent.vbs', [Convert]::FromBase64String('${vbsB64}'))"`,
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllBytes('%SHOWDRIVE_DIR%\\Stop-ShowDrive-Bridge.bat', [Convert]::FromBase64String('${stopBatB64}'))"`,
    // Register showdrive-bridge:// per-user protocol (no Admin UAC prompt, ignores URL args for security)
    'reg add "HKCU\\Software\\Classes\\showdrive-bridge" /ve /d "URL:ShowDrive DAW Bridge" /f >nul 2>nul',
    'reg add "HKCU\\Software\\Classes\\showdrive-bridge" /v "URL Protocol" /d "" /f >nul 2>nul',
    'reg add "HKCU\\Software\\Classes\\showdrive-bridge\\shell\\open\\command" /ve /d "wscript.exe \\"%SHOWDRIVE_DIR%\\launch-bridge-silent.vbs\\"" /f >nul 2>nul'
  );

  if (options.autoStartOnLogin) {
    winLines.push(
      'reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" /v "ShowDriveLocalBridge" /d "wscript.exe \\"%SHOWDRIVE_DIR%\\launch-bridge-silent.vbs\\"" /f >nul 2>nul'
    );
  }

  winLines.push(
    'echo [4/4] Starting ShowDrive DAW Bridge silently in the background...',
    'start "" wscript.exe "%SHOWDRIVE_DIR%\\launch-bridge-silent.vbs"',
    'echo.',
    'echo ====================================================',
    'echo   ALL SET! ShowDrive DAW Bridge is running silently.',
    'echo   No extra window needed — returning to ShowDrive...',
    'echo ====================================================',
    'timeout /t 3 /nobreak >nul',
    'exit /b 0'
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
  const [autoStartOnLogin, setAutoStartOnLogin] = useState<boolean>(true);
  const [waitingForSetupFile, setWaitingForSetupFile] = useState(false);
  const [downloadedFileName, setDownloadedFileName] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [lastProbeMessage, setLastProbeMessage] = useState<string | null>(null);
  const {
    isConnected,
    isChecking,
    isLaunching,
    installedBefore,
    launchTimedOut,
    dismissed,
    bridgeVersion,
    recheck,
    launchBridge,
    restoreNotice,
  } = useLocalBridgeStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    return subscribeToOpenLocalBridgeGuide(() => {
      setLastProbeMessage(null);
      setWaitingForSetupFile(false);
      setIsOpen(true);
    });
  }, []);

  useEffect(() => {
    if (isConnected) {
      setWaitingForSetupFile(false);
    }
  }, [isConnected]);

  useEffect(() => {
    if (!isOpen) {
      stopBridgeAutoPolling();
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  if (!isOpen) return null;

  const localRunCommand =
    activeOs === 'win'
      ? 'wscript "%USERPROFILE%\\Documents\\ShowDrive\\launch-bridge-silent.vbs"'
      : '"$HOME/Documents/ShowDrive/launch-bridge-silent.sh"';

  const handleDownloadInstaller = () => {
    const filename = downloadBridgeLauncherScript(activeOs, {
      createDocumentsFolder,
      installDawDrivers,
      autoStartOnLogin,
    });
    setDownloadedFileName(filename);
    setWaitingForSetupFile(true);
    setLastProbeMessage(null);
    // Automatically watch in the background so the moment they double-click the file, the UI turns green!
    startWaitingForBridgeInstall(90000);
  };

  const handleLaunchNow = async () => {
    setLastProbeMessage(null);
    const result = await launchBridge();
    if (result.state === 'connected') {
      setLastProbeMessage('Connected! ShowDrive DAW Bridge is running silently in the background.');
    } else {
      setLastProbeMessage(
        'If this is your first time on this computer, click "Install DAW Bridge (One-Time)" below first.'
      );
    }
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
      setLastProbeMessage('DAW Bridge is active and running silently in the background.');
    } else {
      setLastProbeMessage(
        'Bridge is not running yet. Click "Launch DAW Bridge" or run the one-time setup below.'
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
                ShowDrive DAW Bridge
              </h2>
              <span
                className={`text-xs font-semibold ${
                  isConnected ? 'text-emerald-300' : isLaunching ? 'text-cyan-300' : 'text-amber-300'
                }`}
              >
                ·{' '}
                {isConnected
                  ? `Connected${bridgeVersion ? ` (v${bridgeVersion})` : ''}`
                  : isLaunching
                  ? 'Starting Silently…'
                  : 'Not Running'}
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              Runs silently in the background with no extra windows—connects your DAW, MIDI transport, and local music drives automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors cursor-pointer shrink-0"
            aria-label="Close DAW Bridge setup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5">
          {/* Live Status & Effortless 1-Click Launch / Setup Card */}
          <div
            className={`rounded-2xl border p-4 space-y-3.5 ${
              isConnected
                ? 'border-emerald-500/40 bg-emerald-950/25'
                : 'border-cyan-500/35 bg-neutral-900/70'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                {isConnected ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : isLaunching || waitingForSetupFile ? (
                  <RefreshCw className="w-5 h-5 text-cyan-400 animate-spin shrink-0 mt-0.5" />
                ) : (
                  <Sparkles className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className={`text-sm font-bold ${isConnected ? 'text-emerald-200' : 'text-white'}`}>
                    {isConnected
                      ? 'Local Background Helper Active — Ready to Link Your DAW'
                      : isLaunching
                      ? 'Starting DAW Bridge Silently in the Background…'
                      : waitingForSetupFile
                      ? 'Waiting for Setup to Finish (Auto-Connecting…)'
                      : installedBefore
                      ? 'Ready for 1-Click Silent Launch'
                      : 'Simple One-Time Setup — Then Automatic Forever'}
                  </div>
                  <p className="text-xs text-neutral-300 mt-0.5 leading-relaxed">
                    {lastProbeMessage ||
                      (isConnected
                        ? 'Your local ShowDrive workspace helper is running. To actually link Mixcraft 10 or another DAW: (1) open loopMIDI on Windows and click "+" to create a virtual MIDI port, then (2) go to Recording Studio → 4. External DAW Bridge to select your DAW, MIDI port, and VB-Cable audio bus.'
                        : waitingForSetupFile
                        ? 'Double-click the setup file in your browser Downloads bar once. It closes itself in ~3 seconds and this screen turns green automatically.'
                        : launchTimedOut
                        ? 'We tried waking the background bridge, but it looks like it has not been installed on this computer yet. Click "Install DAW Bridge (One-Time)" below.'
                        : 'Set it up once in 10 seconds—after that, it launches silently when you turn on your computer or whenever you click Launch DAW Bridge.')}
                  </p>
                </div>
              </div>
              {isConnected && (
                <button
                  type="button"
                  onClick={() => void handleRecheck()}
                  disabled={isChecking}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-semibold text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3 h-3 text-emerald-400 ${isChecking ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              )}
            </div>

            {/* Primary Action Buttons (Zero Tech Jargon) */}
            {!isConnected && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isLaunching}
                  onClick={() => void handleLaunchNow()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-neutral-950 text-xs font-black inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-lg shadow-emerald-500/15"
                >
                  {isLaunching ? (
                    <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Play className="w-4 h-4 shrink-0" />
                  )}
                  <span>{isLaunching ? 'Starting Silently…' : 'Launch DAW Bridge'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadInstaller}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-black inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    Install DAW Bridge (One-Time · {activeOs === 'mac' ? 'macOS' : 'Windows'})
                  </span>
                </button>

                {isInstallable && !isInstalled && (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MonitorDown className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>Install Desktop App</span>
                  </button>
                )}
              </div>
            )}

            {/* Ultra-Simple 2-Step Visual Prompt Right After Clicking Install */}
            {downloadedFileName && !isConnected && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 p-3 space-y-1.5 text-xs">
                <div className="font-bold text-amber-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Setup file downloaded — 2 quick steps:</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-neutral-200 leading-relaxed">
                  <li>
                    Open your browser&apos;s <strong>Downloads</strong> bar (top-right) and double-click{' '}
                    <span className="font-semibold text-white">{downloadedFileName}</span> once.
                    {activeOs === 'win' && (
                      <span className="text-neutral-400">
                        {' '}
                        (If Windows asks, click &ldquo;More info&rdquo; → &ldquo;Run anyway&rdquo;.)
                      </span>
                    )}
                  </li>
                  <li>
                    Wait about <strong>3 seconds</strong>—the setup window closes itself automatically, the bridge stays hidden in the background, and ShowDrive turns green right here!
                  </li>
                </ol>
              </div>
            )}
          </div>

          {/* OS Selector & Clean Setup Options */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-neutral-200 flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5 text-cyan-400" />
                <span>What the One-Time Setup Configures Automatically</span>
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

            <div className="rounded-xl border border-neutral-800 bg-neutral-900/45 divide-y divide-neutral-800/80 overflow-hidden">
              {/* Option 1: Silent Background Auto-Start */}
              <label className="flex items-start gap-3 p-3.5 cursor-pointer hover:bg-neutral-900/70 transition-colors">
                <input
                  type="checkbox"
                  checked={autoStartOnLogin}
                  onChange={(e) => setAutoStartOnLogin(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-600 bg-neutral-950 accent-emerald-400 cursor-pointer shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Run Silently in the Background &amp; Start Automatically at Login</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    Hides the server window completely and registers the 1-click &ldquo;Launch DAW Bridge&rdquo; button so you never have to keep an extra window open during a show.
                  </p>
                </div>
              </label>

              {/* Option 2: Documents/ShowDrive folder */}
              <label className="flex items-start gap-3 p-3.5 cursor-pointer hover:bg-neutral-900/70 transition-colors">
                <input
                  type="checkbox"
                  checked={createDocumentsFolder}
                  onChange={(e) => setCreateDocumentsFolder(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-600 bg-neutral-950 accent-cyan-400 cursor-pointer shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <FolderPlus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>Create Organized ShowDrive Folders (Documents / ShowDrive)</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    Sets up ready-to-use folders for Local Media, Karaoke, DJ Crates, Saved Stems, DAW Masters, and OBS Recordings.
                  </p>
                </div>
              </label>

              {/* Option 3: Virtual MIDI + Audio Loopback Drivers */}
              <div className="p-3.5 hover:bg-neutral-900/70 transition-colors">
                <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={installDawDrivers}
                    onChange={(e) => setInstallDawDrivers(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-neutral-600 bg-neutral-950 accent-amber-400 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                        <Cable className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>
                          {activeOs === 'win'
                            ? 'Install DAW Audio & MIDI Drivers (VB-Cable + loopMIDI)'
                            : 'Install DAW Audio & MIDI Drivers (BlackHole 2ch + IAC MIDI)'}
                        </span>
                      </span>
                      <span className="text-[11px] font-medium text-emerald-300">
                        · Included Free
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      {activeOs === 'win'
                        ? 'Connects ShowDrive directly to REAPER, Ableton, FL Studio, Pro Tools, Studio One, or Cubase with low-latency audio & MIDI sync.'
                        : 'Routes stereo audio & MIDI transport cleanly between ShowDrive and Logic Pro, Ableton, REAPER, or Pro Tools.'}
                    </p>
                  </div>
                </label>

                {!hasFullPaidPlan && (
                  <div className="mt-2 pl-7 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-neutral-400">
                    <span>
                      Live DAW routing &amp; booth tools stay unlocked during your 14-day trial.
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
                        View Plans
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Collapsed Advanced Section (Hidden by Default for Non-Technical Users) */}
          <details className="rounded-xl border border-neutral-800 bg-neutral-900/35 group">
            <summary className="px-3.5 py-2.5 text-xs font-semibold text-neutral-400 hover:text-neutral-200 cursor-pointer flex items-center justify-between list-none select-none">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-neutral-500" />
                <span>Advanced Details &amp; Manual Troubleshooting (Optional)</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-neutral-500 group-open:rotate-180 transition-transform" />
            </summary>
            <div className="px-3.5 pb-3.5 pt-2 border-t border-neutral-800/80 space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <HardDrive className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  The silent background bridge listens locally on <code className="text-cyan-300 font-mono">127.0.0.1:47290</code> (never exposed to the internet) and stores files inside <code className="text-neutral-300 font-mono">Documents/ShowDrive</code>. To stop it anytime on Windows, run <code className="text-neutral-300 font-mono">Stop-ShowDrive-Bridge.bat</code> inside that folder.
                </p>
              </div>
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
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => void handleRecheck()}
                  disabled={isChecking}
                  className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-semibold text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 text-cyan-400 ${isChecking ? 'animate-spin' : ''}`} />
                  <span>{isChecking ? 'Checking…' : 'Check Connection Manually'}</span>
                </button>
              </div>
            </div>
          </details>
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
                Re-show DAW Bridge banner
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
