import { contextBridge, ipcRenderer } from 'electron';
import type { LiveTokenResult } from '../shared/live-token-result';

export interface CredentialStatus {
  readonly configured: boolean;
  readonly secure: boolean;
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
});

contextBridge.exposeInMainWorld('hop', bridge);
