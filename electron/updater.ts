import { app, shell } from 'electron';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import {
  chmod,
  copyFile,
  mkdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {
  UPDATE_MANIFEST_URL,
  parseManifest,
  resolveUpdateStatus,
  type DownloadProgress,
  type UpdatePlatform,
  type UpdateStatus,
} from '../shared/updates';

const CHECK_TIMEOUT_MS = 20_000;
const DOWNLOAD_TIMEOUT_MS = 15 * 60_000;
const RELEASES_PAGE = 'https://github.com/ryon-solos/Hop-Bot/releases/latest';

export interface InstallResult {
  readonly ok: boolean;
  readonly message: string;
}

type ProgressListener = (progress: DownloadProgress) => void;

function isDebInstall(): boolean {
  return (
    process.platform === 'linux' &&
    !process.env.APPIMAGE &&
    app.isPackaged &&
    process.execPath.startsWith('/opt/Hop/')
  );
}

function currentPlatform(): UpdatePlatform | null {
  switch (process.platform) {
    case 'linux':
      return isDebInstall() ? 'linux-deb' : 'linux';
    case 'win32':
      return 'win32';
    case 'android':
      return 'android';
    default:
      return null;
  }
}

export function manifestUrl(): string {
  return process.env.HOP_UPDATE_MANIFEST_URL ?? UPDATE_MANIFEST_URL;
}

export function canAutoInstall(): boolean {
  if (process.platform === 'linux') {
    return Boolean(process.env.APPIMAGE) || isDebInstall();
  }
  return false;
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  const platform = currentPlatform();
  if (!platform) {
    return {
      kind: 'unsupported',
      message: 'Cloud updates are not available for this platform yet.',
    };
  }

  try {
    const response = await fetch(manifestUrl(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': `Hop/${app.getVersion()}`,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });

    if (response.status === 404) {
      return {
        kind: 'unsupported',
        message: 'There is no published Hop release yet.',
      };
    }
    if (!response.ok) {
      return {
        kind: 'error',
        message: `The update server answered ${response.status}.`,
      };
    }

    const manifest = parseManifest(await response.json());
    if (!manifest) {
      return {
        kind: 'error',
        message: 'The update manifest is malformed or failed its security checks.',
      };
    }

    return resolveUpdateStatus(
      app.getVersion(),
      manifest,
      platform,
      canAutoInstall(),
    );
  } catch (error) {
    return {
      kind: 'error',
      message:
        error instanceof Error && error.name === 'TimeoutError'
          ? 'The update check timed out.'
          : 'Could not reach the update server. Check your connection.',
    };
  }
}

export function openReleasesPage(): void {
  void shell.openExternal(RELEASES_PAGE);
}

export class UpdateInstaller {
  private pending: Extract<UpdateStatus, { kind: 'available' }> | null = null;

  remember(status: UpdateStatus): void {
    this.pending = status.kind === 'available' ? status : null;
  }

  get available(): boolean {
    return this.pending !== null;
  }

  async install(onProgress: ProgressListener): Promise<InstallResult> {
    const pending = this.pending;
    if (!pending) {
      return { ok: false, message: 'Check for updates before installing.' };
    }
    if (isDebInstall()) {
      return installDeb(pending, onProgress);
    }
    if (process.platform !== 'linux' || !process.env.APPIMAGE) {
      return {
        ok: false,
        message:
          'This build cannot replace itself automatically. Download the new version from the releases page.',
      };
    }

    const appImage = path.resolve(process.env.APPIMAGE);
    const work = path.join(
      app.getPath('userData'),
      'updates',
      pending.version,
    );
    const downloadPath = path.join(work, 'Hop.update.AppImage');
    const markerPath = path.join(work, 'healthy');

    try {
      await mkdir(work, { recursive: true });
      await rm(markerPath, { force: true });
      await download(
        pending.url,
        downloadPath,
        pending.sha256,
        pending.size,
        onProgress,
      );
      await chmod(downloadPath, 0o755);

      await launchWithRollback({
        appImage,
        downloadPath,
        markerPath,
      });

      return {
        ok: true,
        message: 'Update verified. Hop is restarting.',
      };
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : 'The update could not be installed.',
      };
    }
  }
}

async function installDeb(
  pending: Extract<UpdateStatus, { kind: 'available' }>,
  onProgress: ProgressListener,
): Promise<InstallResult> {
  const work = path.join(app.getPath('userData'), 'updates', pending.version);
  const debPath = path.join(work, 'Hop.update.deb');

  try {
    await mkdir(work, { recursive: true });
    await download(pending.url, debPath, pending.sha256, pending.size, onProgress);

    const installed = await installWithPrivileges(debPath);
    if (!installed.ok) return installed;

    app.relaunch();
    setTimeout(() => app.quit(), 400);
    return { ok: true, message: 'Update installed. Hop is restarting.' };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : 'The update could not be installed.',
    };
  }
}

async function installWithPrivileges(file: string): Promise<InstallResult> {
  if (process.getuid?.() === 0) {
    return runCommand('dpkg', ['-i', file], 5 * 60_000);
  }

  const sudo = await runCommand('sudo', ['-n', 'dpkg', '-i', file], 20_000);
  if (sudo.ok) return sudo;

  const pkexec = await runCommand(
    'pkexec',
    ['--disable-internal-agent', 'dpkg', '-i', file],
    10 * 60_000,
  );
  if (pkexec.ok) return pkexec;

  return /not installed|no polkit|not found/i.test(pkexec.message)
    ? {
        ok: false,
        message:
          'Hop could not find a system installer (pkexec). Download the new version from the releases page.',
      }
    : pkexec;
}

function runCommand(
  command: string,
  args: string[],
  timeoutMs: number,
): Promise<InstallResult> {
  return new Promise((resolve) => {
    let settled = false;
    let stderr = '';
    let timer: NodeJS.Timeout | undefined;

    const finish = (result: InstallResult) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };

    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });

    timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish({ ok: false, message: 'The installer timed out.' });
    }, timeoutMs);

    child.stderr?.on('data', (chunk) => {
      stderr = (stderr + String(chunk)).slice(-800);
    });

    child.on('error', (error) => {
      finish({
        ok: false,
        message:
          (error as NodeJS.ErrnoException).code === 'ENOENT'
            ? `${command} is not installed.`
            : error.message,
      });
    });

    child.on('close', (code) => {
      if (code === 0) {
        finish({ ok: true, message: 'Installed.' });
        return;
      }
      finish({ ok: false, message: describeExit(code, stderr) });
    });
  });
}

function describeExit(code: number | null, stderr: string): string {
  if (code === 126) {
    return 'Authorization was cancelled, or no system authorization agent is running.';
  }
  if (code === 127) {
    return 'The system package manager was not found.';
  }
  const line = stderr
    .split('\n')
    .map((part) => part.trim())
    .filter(Boolean)
    .at(-1);
  return line
    ? line.slice(0, 240)
    : `The installer exited with code ${code ?? 'unknown'}.`;
}

async function download(
  url: string,
  destination: string,
  expectedSha: string,
  expectedSize: number | undefined,
  onProgress: ProgressListener,
): Promise<void> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/octet-stream',
      'User-Agent': `Hop/${app.getVersion()}`,
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok || !response.body) {
    throw new Error(`Download failed with status ${response.status}.`);
  }

  const declared = Number(response.headers.get('content-length') ?? 0);
  const total = expectedSize ?? (declared > 0 ? declared : 0);
  if (expectedSize && declared > 0 && declared !== expectedSize) {
    throw new Error('The download size did not match the release manifest.');
  }

  const hash = createHash('sha256');
  const file = createWriteStream(destination, { mode: 0o755 });
  const reader = response.body.getReader();
  let received = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      received += value.byteLength;
      hash.update(value);
      if (!file.write(value)) {
        await new Promise<void>((resolve, reject) => {
          file.once('drain', resolve);
          file.once('error', reject);
        });
      }
      onProgress({ received, total });
    }
  } finally {
    await new Promise<void>((resolve, reject) => {
      file.end((error?: Error | null) =>
        error ? reject(error) : resolve(),
      );
    });
    reader.releaseLock();
  }

  if (expectedSize && received !== expectedSize) {
    await rm(destination, { force: true });
    throw new Error('The download was incomplete.');
  }
  if (hash.digest('hex') !== expectedSha) {
    await rm(destination, { force: true });
    throw new Error('The downloaded update failed its SHA-256 check.');
  }
}

interface LaunchOptions {
  readonly appImage: string;
  readonly downloadPath: string;
  readonly markerPath: string;
}

async function launchWithRollback(options: LaunchOptions): Promise<void> {
  const { appImage, downloadPath, markerPath } = options;
  const backup = `${appImage}.old`;
  const staged = `${appImage}.next`;
  const watcher = path.join(path.dirname(markerPath), 'watchdog.sh');

  await rm(backup, { force: true });
  await rm(staged, { force: true });
  await copyFile(downloadPath, staged);

  try {
    await rename(appImage, backup);
    await rename(staged, appImage);
  } catch (error) {
    await rename(backup, appImage).catch(() => undefined);
    throw new Error(
      'Hop could not replace its AppImage. Check that the folder is writable.',
      { cause: error },
    );
  }

  await chmod(appImage, 0o755);

  await writeFile(watcher, watchdogScript(), { mode: 0o700 });
  await writeFile(markerPath, '', { mode: 0o600 });

  const watchdog = spawn(
    '/bin/sh',
    [watcher, markerPath, appImage, backup, String(process.pid)],
    {
      detached: true,
      stdio: 'ignore',
    },
  );
  watchdog.unref();

  setTimeout(() => app.quit(), 200);
}

function watchdogScript(): string {
  return `#!/bin/sh
# Hop update watchdog. Waits for the old app to exit, starts the new one, and
# restores the previous AppImage unless the new build reports a healthy window.
marker="$1"
appimage="$2"
backup="$3"
oldpid="$4"

n=0
while kill -0 "$oldpid" 2>/dev/null && [ "$n" -lt 100 ]; do
  sleep 0.1
  n=$((n + 1))
done

HOP_UPDATE_PROBE="$marker" "$appimage" >/dev/null 2>&1 &
newpid=$!

n=0
while [ "$n" -lt 45 ]; do
  if [ -f "$marker" ]; then
    rm -f "$marker" "$backup"
    exit 0
  fi
  sleep 1
  n=$((n + 1))
done

# The new build never reported a healthy window. Put the old build back.
if [ "$newpid" -gt 0 ]; then
  kill "$newpid" 2>/dev/null
  sleep 1
  kill -9 "$newpid" 2>/dev/null
fi
if [ -f "$backup" ]; then
  mv -f "$backup" "$appimage"
  chmod +x "$appimage"
  "$appimage" >/dev/null 2>&1 &
fi
exit 1
`;
}

export async function markUpdateHealthy(): Promise<void> {
  const marker = process.env.HOP_UPDATE_PROBE;
  if (!marker) return;
  try {
    await writeFile(marker, app.getVersion(), { mode: 0o600 });
  } catch (error) {
    console.error('[hop] could not write update health marker', error);
  }
}

