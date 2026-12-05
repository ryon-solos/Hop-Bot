import { app, BrowserWindow, ipcMain, Menu, session, shell } from 'electron';
import path from 'node:path';
import { createEphemeralToken } from '../shared/live-token';
import {
  describeTokenError,
  tokenFailure,
  type LiveTokenResult,
} from '../shared/live-token-result';
import { CredentialStore } from './credentials';
import {
  checkForUpdates,
  markUpdateHealthy,
  openReleasesPage,
  UpdateInstaller,
} from './updater';

const devServerUrl = process.env.VITE_DEV_SERVER_URL;

app.setName('Hop');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerPermissionHandlers();
    registerIpc();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });
}

function registerPermissionHandlers(): void {
  const allowedOrigin = devServerUrl ?? 'file://';

  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback, details) => {
      const trusted = webContents.getURL().startsWith(allowedOrigin);
      const mediaTypes =
        'mediaTypes' in details ? details.mediaTypes : undefined;
      const wantsMedia =
        permission === 'media' &&
        (mediaTypes?.some((type) => type === 'audio' || type === 'video') ??
          false);
      callback(trusted && wantsMedia);
    },
  );

  session.defaultSession.setPermissionCheckHandler(
    (webContents, permission) => {
      const trusted = webContents?.getURL().startsWith(allowedOrigin) ?? false;
      return trusted && permission === 'media';
    },
  );
}

function registerIpc(): void {
  const credentials = new CredentialStore();
  const installer = new UpdateInstaller();

  ipcMain.handle('hop:get-live-token', async (): Promise<LiveTokenResult> => {
    const apiKey = credentials.getApiKey();
    if (!apiKey) {
      return tokenFailure(
        'NO_KEY',
        'No Gemini API key is configured. Add one in Settings, or set GEMINI_API_KEY and restart Hop.',
      );
    }

    try {
      const token = await createEphemeralToken(apiKey);
      return { ok: true, ...token };
    } catch (error) {
      console.error('[hop] token request failed', error);
      return describeTokenError(error);
    }
  });

  ipcMain.handle('hop:get-credential-status', () => credentials.status());

  ipcMain.handle('hop:set-credential', (_event, value: unknown) => {
    if (typeof value !== 'string') {
      throw new Error('API key must be a string');
    }
    const key = value.trim();
    if (key.length < 10 || key.length > 300) {
      throw new Error('That does not look like a Gemini API key');
    }
    return credentials.setApiKey(key);
  });

  ipcMain.handle('hop:clear-credential', () => {
    credentials.clearApiKey();
    return credentials.status();
  });

  ipcMain.handle('hop:check-updates', async () => {
    const status = await checkForUpdates();
    installer.remember(status);
    return status;
  });

  ipcMain.handle('hop:install-update', (event) => {
    return installer.install((progress) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('hop:update-progress', progress);
      }
    });
  });

  ipcMain.handle('hop:open-releases', () => {
    openReleasesPage();
  });

  ipcMain.handle('hop:toggle-fullscreen', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return false;

    const next = !window.isFullScreen();
    window.setFullScreen(next);
    return next;
  });

  ipcMain.handle('hop:is-fullscreen', (event) => {
    return BrowserWindow.fromWebContents(event.sender)?.isFullScreen() ?? false;
  });
}

function createMainWindow(): void {
  const window = new BrowserWindow({
    width: 1240,
    height: 840,
    minWidth: 900,
    minHeight: 620,
    show: false,
    title: 'Hop',
    backgroundColor: '#050506',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  window.once('ready-to-show', () => {
    window.show();
    void markUpdateHealthy();
  });

  window.on('enter-full-screen', () => {
    window.webContents.send('hop:fullscreen-changed', true);
  });

  window.on('leave-full-screen', () => {
    window.webContents.send('hop:fullscreen-changed', false);
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    const current = window.webContents.getURL();
    if (url === current) return;
    event.preventDefault();
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
  });

  if (devServerUrl) {
    void window.loadURL(devServerUrl);
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') {
        window.webContents.toggleDevTools();
        event.preventDefault();
      }
    });
  } else {
    void window.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
