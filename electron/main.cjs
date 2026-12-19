'use strict';

const fs = require('fs');
const http = require('http');
const https = require('https');
const net = require('net');
const path = require('path');
const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  screen,
  session,
  shell,
  utilityProcess,
} = require('electron');

const DEFAULT_CLOUD_URL = 'https://showdrive.ca';
const PREFERRED_LOCAL_PORT = Number(process.env.SHOWDRIVE_PORT || process.env.PORT || 3000);

const ALLOWED_PERMISSIONS = new Set([
  'media',
  'audioCapture',
  'midi',
  'midiSysex',
  'fullscreen',
  'clipboard-read',
  'clipboard-sanitized-write',
  'display-capture',
  'window-management',
]);

const GOOGLE_OAUTH_POPUP_HOSTS = new Set([
  'accounts.google.com',
  'accounts.youtube.com',
  'myaccount.google.com',
  'gds.google.com',
  'apis.google.com',
  'content.googleapis.com',
]);

let mainWindow = null;
let serverProcess = null;
let serverPort = PREFERRED_LOCAL_PORT;
let activeAppOrigin = DEFAULT_CLOUD_URL;
let runningMode = 'cloud'; // 'cloud' | 'local'
let isQuitting = false;
const childWindows = new Map();

function loadOptionalEnvFile(filePath) {
  const env = {};
  if (!fs.existsSync(filePath)) return env;
  try {
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
        env[key] = val;
      }
    }
  } catch (err) {
    console.warn('[ShowDrive Desktop] Failed to parse userData .env:', err?.message || err);
  }
  return env;
}

function normalizeCloudUrl(rawUrl) {
  const fallback = DEFAULT_CLOUD_URL;
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
    if (parsed.protocol === 'https:' || isLocalHttp) {
      return parsed.origin;
    }
  } catch {
    // fall back to default
  }
  return fallback;
}

function checkUrlReachable(targetUrl, timeoutMs = 4000) {
  return new Promise((resolve) => {
    try {
      const parsed = new URL(targetUrl);
      const client = parsed.protocol === 'https:' ? https : http;
      const req = client.get(
        parsed,
        {
          headers: {
            'User-Agent': 'ShowDrive-Desktop-HealthCheck/1.0',
          },
        },
        (res) => {
          res.resume();
          resolve(Boolean(res.statusCode && res.statusCode < 500));
        }
      );
      req.on('error', () => resolve(false));
      req.setTimeout(timeoutMs, () => {
        req.destroy();
        resolve(false);
      });
    } catch {
      resolve(false);
    }
  });
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, '0.0.0.0');
  });
}

async function findAvailablePort(startPort) {
  const base = Number.isInteger(startPort) && startPort > 0 && startPort < 65535 ? startPort : 3000;
  for (let offset = 0; offset < 25; offset++) {
    const candidate = base + offset;
    if (await isPortAvailable(candidate)) return candidate;
  }
  return base;
}

function isTrustedAppOrigin(urlString) {
  if (!urlString) return false;
  try {
    const parsed = new URL(urlString, activeAppOrigin);
    const active = new URL(activeAppOrigin);
    if (parsed.origin === active.origin) return true;
    // Allow www.showdrive.ca <-> showdrive.ca seamlessly in cloud mode
    if (
      active.protocol === 'https:' &&
      parsed.protocol === 'https:' &&
      parsed.hostname.replace(/^www\./, '') === active.hostname.replace(/^www\./, '')
    ) {
      return true;
    }
    // Allow localhost <-> 127.0.0.1 in local fallback mode
    if (
      runningMode === 'local' &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      Number(parsed.port || 80) === serverPort
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isGoogleOAuthPopupUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    return parsed.protocol === 'https:' && GOOGLE_OAUTH_POPUP_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

function isSafeExternalUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getCleanChromeUserAgent() {
  const base = app.userAgentFallback || '';
  return base
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s*ShowDrive\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function waitForLocalServerReady(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (Date.now() > deadline) {
        reject(new Error(`ShowDrive local server did not respond on port ${port} within ${timeoutMs / 1000}s.`));
        return;
      }
      const req = http.get(`http://127.0.0.1:${port}/api/auth/me`, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) {
          resolve();
        } else {
          setTimeout(attempt, 250);
        }
      });
      req.on('error', () => setTimeout(attempt, 250));
      req.setTimeout(1500, () => {
        req.destroy();
        setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

function startEmbeddedLocalServer(port, userEnv) {
  const appRoot = app.getAppPath();
  const serverEntry = path.join(appRoot, 'dist', 'server.mjs');
  if (!fs.existsSync(serverEntry)) {
    throw new Error(
      `Missing compiled server at ${serverEntry}. Run "npm run build" before launching Electron.`
    );
  }

  const userDataDir = app.getPath('userData');
  const dataDir = path.join(userDataDir, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  serverProcess = utilityProcess.fork(serverEntry, [], {
    cwd: appRoot,
    env: {
      ...process.env,
      ...userEnv,
      NODE_ENV: 'production',
      PORT: String(port),
      DATA_DIR: dataDir,
    },
    stdio: 'pipe',
  });

  if (serverProcess.stdout) {
    serverProcess.stdout.on('data', (chunk) => {
      process.stdout.write(`[server] ${chunk.toString()}`);
    });
  }
  if (serverProcess.stderr) {
    serverProcess.stderr.on('data', (chunk) => {
      process.stderr.write(`[server] ${chunk.toString()}`);
    });
  }

  serverProcess.on('exit', (code) => {
    serverProcess = null;
    if (!isQuitting && code !== 0) {
      console.error(`[ShowDrive Desktop] Embedded server exited unexpectedly (code ${code}).`);
    }
  });
}

function stopEmbeddedServer() {
  if (!serverProcess) return;
  try {
    serverProcess.kill();
  } catch {
    // ignore
  }
  serverProcess = null;
}

function resolveWindowIcon() {
  const candidates = [
    path.join(app.getAppPath(), 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    path.join(app.getAppPath(), 'build', 'icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function getSharedWebPreferences() {
  return {
    preload: path.join(__dirname, 'preload.cjs'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    backgroundThrottle: false,
  };
}

function attachWindowOpenHandler(win) {
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    // Allow Google Identity Services / OAuth popups to keep window.opener.postMessage working
    if (isGoogleOAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          backgroundColor: '#ffffff',
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }

    if (isTrustedAppOrigin(url)) {
      openManagedPopout(url, frameName || '_blank');
      return { action: 'deny' };
    }

    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

function openManagedPopout(rawUrl, targetName) {
  let resolvedUrl;
  try {
    resolvedUrl = new URL(String(rawUrl || '/'), activeAppOrigin).toString();
  } catch {
    return false;
  }

  if (!isTrustedAppOrigin(resolvedUrl)) {
    if (isSafeExternalUrl(resolvedUrl)) {
      shell.openExternal(resolvedUrl);
      return true;
    }
    return false;
  }

  const key = String(targetName || '_blank').trim() || '_blank';
  if (key !== '_blank' && childWindows.has(key)) {
    const existing = childWindows.get(key);
    if (existing && !existing.isDestroyed()) {
      existing.loadURL(resolvedUrl);
      if (existing.isMinimized()) existing.restore();
      existing.focus();
      return true;
    }
    childWindows.delete(key);
  }

  // Place Stage Display / Video Output windows on a secondary TV/projector if connected
  const isStageOrVideo = /StagePopout|VideoOutput/i.test(key);
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const secondary = isStageOrVideo ? displays.find((d) => d.id !== primary.id) : null;

  const bounds = secondary
    ? {
        x: secondary.bounds.x,
        y: secondary.bounds.y,
        width: secondary.bounds.width,
        height: secondary.bounds.height,
      }
    : {
        width: isStageOrVideo ? 1280 : 1180,
        height: isStageOrVideo ? 720 : 820,
      };

  const popout = new BrowserWindow({
    ...bounds,
    title: 'ShowDrive',
    icon: resolveWindowIcon(),
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    webPreferences: getSharedWebPreferences(),
  });

  if (secondary && isStageOrVideo) {
    popout.maximize();
  }

  attachWindowOpenHandler(popout);
  popout.loadURL(resolvedUrl);

  if (key !== '_blank') {
    childWindows.set(key, popout);
    popout.on('closed', () => {
      if (childWindows.get(key) === popout) {
        childWindows.delete(key);
      }
    });
  }

  return true;
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    title: runningMode === 'local' ? 'ShowDrive (Offline Local Mode)' : 'ShowDrive',
    icon: resolveWindowIcon(),
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    webPreferences: getSharedWebPreferences(),
  });

  attachWindowOpenHandler(mainWindow);
  mainWindow.loadURL(activeAppOrigin);

  mainWindow.on('closed', () => {
    mainWindow = null;
    for (const win of childWindows.values()) {
      if (win && !win.isDestroyed()) win.close();
    }
    childWindows.clear();
  });
}

function configureSession() {
  const cleanUa = getCleanChromeUserAgent();
  if (cleanUa) {
    app.userAgentFallback = cleanUa;
    session.defaultSession.setUserAgent(cleanUa);
  }

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents?.getURL() || '';
    const allowed = isTrustedAppOrigin(url) && ALLOWED_PERMISSIONS.has(permission);
    callback(allowed);
  });

  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const origin = requestingOrigin || webContents?.getURL() || '';
    return isTrustedAppOrigin(origin) && ALLOWED_PERMISSIONS.has(permission);
  });
}

ipcMain.on('showdrive:open-window', (event, payload) => {
  const senderUrl = event.senderFrame?.url || '';
  if (!isTrustedAppOrigin(senderUrl)) {
    event.returnValue = false;
    return;
  }
  const { url, target } = payload || {};
  event.returnValue = openManagedPopout(url, target);
});

ipcMain.on('showdrive:open-external', (event, url) => {
  const senderUrl = event.senderFrame?.url || '';
  if (!isTrustedAppOrigin(senderUrl)) return;
  if (typeof url === 'string' && isSafeExternalUrl(url)) {
    shell.openExternal(url);
  }
});

// Single-instance lock prevents duplicate booth instances colliding
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      const userDataDir = app.getPath('userData');
      const userEnv = loadOptionalEnvFile(path.join(userDataDir, '.env'));

      const requestedMode = String(
        process.env.SHOWDRIVE_MODE || userEnv.SHOWDRIVE_MODE || 'cloud'
      )
        .trim()
        .toLowerCase();

      const cloudOrigin = normalizeCloudUrl(
        process.env.SHOWDRIVE_CLOUD_URL || userEnv.SHOWDRIVE_CLOUD_URL || DEFAULT_CLOUD_URL
      );

      let useCloud = requestedMode !== 'local';
      if (useCloud) {
        const cloudOnline = await checkUrlReachable(`${cloudOrigin}/api/health`, 4000);
        if (!cloudOnline) {
          console.warn(
            `[ShowDrive Desktop] ${cloudOrigin} unreachable — falling back to offline local booth server.`
          );
          useCloud = false;
        }
      }

      if (useCloud) {
        runningMode = 'cloud';
        activeAppOrigin = cloudOrigin;
        console.log(`[ShowDrive Desktop] Connected to live cloud backend: ${activeAppOrigin}`);
      } else {
        runningMode = 'local';
        serverPort = await findAvailablePort(PREFERRED_LOCAL_PORT);
        activeAppOrigin = `http://127.0.0.1:${serverPort}`;
        startEmbeddedLocalServer(serverPort, userEnv);
        await waitForLocalServerReady(serverPort);
        console.log(`[ShowDrive Desktop] Running in offline local mode: ${activeAppOrigin}`);
      }

      configureSession();
      createMainWindow();
    } catch (err) {
      dialog.showErrorBox(
        'ShowDrive Startup Error',
        err instanceof Error ? err.message : String(err)
      );
      stopEmbeddedServer();
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopEmbeddedServer();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      isQuitting = true;
      stopEmbeddedServer();
      app.quit();
    }
  });
}
