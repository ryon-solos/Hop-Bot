import { contextBridge, ipcRenderer } from 'electron';
import type { LiveTokenResult } from '../shared/live-token-result';
import type { DownloadProgress, UpdateStatus } from '../shared/updates';

export interface CredentialStatus {
  readonly configured: boolean;
  readonly secure: boolean;
}

export interface InstallResult {
  readonly ok: boolean;
  readonly message: string;
}

const bridge = Object.freeze({
  platform: process.platform,
  versions: Object.freeze({
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  }),
  getLiveToken: (): Promise<LiveTokenResult> =>
    ipcRenderer.invoke('hop:get-live-token') as Promise<LiveTokenResult>,
  getCredentialStatus: (): Promise<CredentialStatus> =>
    ipcRenderer.invoke('hop:get-credential-status') as Promise<CredentialStatus>,
  setCredential: (key: string): Promise<CredentialStatus> =>
    ipcRenderer.invoke('hop:set-credential', key) as Promise<CredentialStatus>,
  clearCredential: (): Promise<CredentialStatus> =>
    ipcRenderer.invoke('hop:clear-credential') as Promise<CredentialStatus>,
  toggleFullscreen: (): Promise<boolean> =>
    ipcRenderer.invoke('hop:toggle-fullscreen') as Promise<boolean>,
  isFullscreen: (): Promise<boolean> =>
    ipcRenderer.invoke('hop:is-fullscreen') as Promise<boolean>,
  onFullscreenChange: (callback: (fullscreen: boolean) => void): void => {
    ipcRenderer.on('hop:fullscreen-changed', (_event, value: boolean) => {
      callback(value);
    });
  },
  checkForUpdates: (): Promise<UpdateStatus> =>
    ipcRenderer.invoke('hop:check-updates') as Promise<UpdateStatus>,
  installUpdate: (): Promise<InstallResult> =>
    ipcRenderer.invoke('hop:install-update') as Promise<InstallResult>,
  openReleases: (): Promise<void> =>
    ipcRenderer.invoke('hop:open-releases') as Promise<void>,
  onUpdateProgress: (
    callback: (progress: DownloadProgress) => void,
  ): (() => void) => {
    const listener = (_event: unknown, progress: DownloadProgress) =>
      callback(progress);
    ipcRenderer.on('hop:update-progress', listener);
    return () => {
      ipcRenderer.removeListener('hop:update-progress', listener);
    };
  },
});

contextBridge.exposeInMainWorld('hop', bridge);
