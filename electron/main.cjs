'use strict';

const fs = require('fs');
const http = require('http');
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

const PREFERRED_PORT = Number(process.env.SHOWDRIVE_PORT || process.env.PORT || 3000);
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

let mainWindow = null;
let serverProcess = null;
let serverPort = PREFERRED_PORT;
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

function getLocalOrigin() {
  return `http://127.0.0.1:${serverPort}`;
}

function isSameLocalOrigin(urlString) {
  try {
    const parsed = new URL(urlString, getLocalOrigin());
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      Number(parsed.port || 80) === serverPort
    );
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

function waitForServerReady(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (Date.now() > deadline) {
        reject(new Error(`ShowDrive server did not respond on port ${port} within ${timeoutMs / 1000}s.`));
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

function startEmbeddedServer(port) {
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

  // Optional user-configured .env inside %APPDATA%/ShowDrive/.env (never baked into installer)
  const userEnv = loadOptionalEnvFile(path.join(userDataDir, '.env'));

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

function getSharedWebPreferences() {
  return {
    preload: path.join(__dirname, 'preload.cjs'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    backgroundThrottle: false,
  };
}

function openManagedPopout(rawUrl, targetName) {
  let resolvedUrl;
  try {
    resolvedUrl = new URL(String(rawUrl || '/'), getLocalOrigin()).toString();
  } catch {
    return false;
  }

  if (!isSameLocalOrigin(resolvedUrl)) {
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
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    webPreferences: getSharedWebPreferences(),
  });

  if (secondary && isStageOrVideo) {
    popout.maximize();
  }

  popout.webContents.setWindowOpenHandler(({ url }) => {
    if (isSameLocalOrigin(url)) {
      openManagedPopout(url, '_blank');
    } else if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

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
    title: 'ShowDrive',
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    webPreferences: getSharedWebPreferences(),
  });

  mainWindow.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (isSameLocalOrigin(url)) {
      openManagedPopout(url, frameName || '_blank');
    } else if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.loadURL(getLocalOrigin());

  mainWindow.on('closed', () => {
    mainWindow = null;
    for (const win of childWindows.values()) {
      if (win && !win.isDestroyed()) win.close();
    }
    childWindows.clear();
  });
}

function configurePermissions() {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents?.getURL() || '';
    const allowed = isSameLocalOrigin(url) && ALLOWED_PERMISSIONS.has(permission);
    callback(allowed);
  });

  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const origin = requestingOrigin || webContents?.getURL() || '';
    return isSameLocalOrigin(origin) && ALLOWED_PERMISSIONS.has(permission);
  });
}

ipcMain.on('showdrive:open-window', (event, payload) => {
  const { url, target } = payload || {};
  event.returnValue = openManagedPopout(url, target);
});

ipcMain.on('showdrive:open-external', (_event, url) => {
  if (typeof url === 'string' && isSafeExternalUrl(url)) {
    shell.openExternal(url);
  }
});

// Single-instance lock prevents two booths colliding on the same port/data files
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
      serverPort = await findAvailablePort(PREFERRED_PORT);
      configurePermissions();
      startEmbeddedServer(serverPort);
      await waitForServerReady(serverPort);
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
    if (BrowserWindow.getAllWindows().length === 0 && serverProcess) {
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
