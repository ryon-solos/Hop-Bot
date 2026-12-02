import { app, safeStorage } from 'electron';
import {
  chmodSync,
  existsSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

interface StoredCredential {
  readonly version: 1;
  readonly encrypted: boolean;
  readonly value: string;
}

export interface CredentialStatus {
  readonly configured: boolean;
  readonly secure: boolean;
}

/**
 * The API key lives outside the renderer. When the OS keyring is available the
 * key is encrypted with Chromium's safeStorage; otherwise it is stored with
 * owner-only permissions and the status reports that it is not encrypted.
 */
export class CredentialStore {
  private readonly filePath = path.join(
    app.getPath('userData'),
    'gemini-credential.json',
  );

  getApiKey(): string | null {
    const fromEnv = process.env.GEMINI_API_KEY?.trim();
    if (fromEnv) return fromEnv;

    if (!existsSync(this.filePath)) return null;

    try {
      const stored = JSON.parse(
        readFileSync(this.filePath, 'utf8'),
      ) as StoredCredential;
      if (!stored.value) return null;
      if (!stored.encrypted) return stored.value;
      if (!safeStorage.isEncryptionAvailable()) return null;
      return safeStorage.decryptString(
        Buffer.from(stored.value, 'base64'),
      );
    } catch {
      return null;
    }
  }

  setApiKey(apiKey: string): CredentialStatus {
    const value = apiKey.trim();
    if (!value) throw new Error('API key cannot be empty');

    const secure = this.canEncrypt();
    const stored: StoredCredential = {
      version: 1,
      encrypted: secure,
      value: secure
        ? safeStorage.encryptString(value).toString('base64')
        : value,
    };

    writeFileSync(this.filePath, JSON.stringify(stored), { mode: 0o600 });
    chmodSync(this.filePath, 0o600);
    return { configured: true, secure };
  }

  clearApiKey(): void {
    if (!existsSync(this.filePath)) return;
    unlinkSync(this.filePath);
  }

  private canEncrypt(): boolean {
    if (!safeStorage.isEncryptionAvailable()) return false;
    try {
      return safeStorage.getSelectedStorageBackend() !== 'basic_text';
    } catch {
      return true;
    }
  }

  status(): CredentialStatus {
    const configured = Boolean(this.getApiKey());
    let secure = false;
    if (configured) {
      if (process.env.GEMINI_API_KEY?.trim()) {
        secure = true;
      } else {
        try {
          const stored = JSON.parse(
            readFileSync(this.filePath, 'utf8'),
          ) as StoredCredential;
          secure = Boolean(stored.encrypted);
        } catch {
          secure = false;
        }
      }
    }
    return { configured, secure };
  }
}
