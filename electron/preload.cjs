'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Exposes the native desktop bridge consumed by src/utils/core/windowRouter.ts.
 * Runs with contextIsolation + sandbox enabled so the renderer never gets raw Node access.
 */
contextBridge.exposeInMainWorld('__SHOWDRIVE_DESKTOP__', {
  isElectron: true,
  platform: process.platform,
  openWindow: (url, target, features) => {
    try {
      return Boolean(
        ipcRenderer.sendSync('showdrive:open-window', {
          url: String(url || '/'),
          target: String(target || '_blank'),
          features: typeof features === 'string' ? features : undefined,
        })
      );
    } catch {
      return false;
    }
  },
  openExternal: (url) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      ipcRenderer.send('showdrive:open-external', url);
    }
  },
  startDesktopGoogleAuth: (options) => {
    return ipcRenderer.invoke('showdrive:desktop-google-auth', {
      connectDrive: Boolean(options && options.connectDrive),
    });
  },
});
