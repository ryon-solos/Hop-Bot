import { spawn } from 'node:child_process';
import process from 'node:process';
import electronBinary from 'electron';
import { context } from 'esbuild';
import { createServer } from 'vite';

const root = process.cwd();
const electronMainContexts = [];
let server;
let electronProcess = null;
let shuttingDown = false;
let restarting = false;
let restartTimer = null;
let firstBuilds = 0;
let markReady;
let devUrl = '';

const ready = new Promise((resolve) => {
  markReady = resolve;
});

const devPlugin = {
  name: 'hop-dev-restart',
  setup(build) {
    build.onEnd((result) => {
      if (result.errors.length > 0) {
        console.error('[hop] electron build failed');
        return;
      }

      firstBuilds += 1;
      if (firstBuilds === 2) {
        markReady();
      } else if (firstBuilds > 2) {
        scheduleRestart();
      }
    });
  },
};

const sharedOptions = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  sourcemap: 'inline',
  logLevel: 'warning',
};

const mainContext = await context({
  ...sharedOptions,
  entryPoints: ['electron/main.ts'],
  outfile: 'dist-electron/main.cjs',
  plugins: [devPlugin],
});

const preloadContext = await context({
  ...sharedOptions,
  entryPoints: ['electron/preload.ts'],
  outfile: 'dist-electron/preload.cjs',
  plugins: [devPlugin],
});

electronMainContexts.push(mainContext, preloadContext);

server = await createServer();
await server.listen();

devUrl = server.resolvedUrls?.local[0] ?? '';
if (!devUrl) {
  throw new Error('Vite did not report a local development URL');
}

process.stdout.write(`[hop] dev server ${devUrl}\n`);

await Promise.all([mainContext.watch(), preloadContext.watch()]);
await ready;
startElectron();

function startElectron() {
  if (shuttingDown) return;

  electronProcess = spawn(electronBinary, ['.'], {
    cwd: root,
    env: { ...process.env, VITE_DEV_SERVER_URL: devUrl },
    stdio: 'inherit',
  });

  electronProcess.on('exit', (code) => {
    electronProcess = null;
    if (shuttingDown || restarting) return;
    void shutdown(code ?? 0);
  });
}

function scheduleRestart() {
  if (shuttingDown) return;

  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    void restartElectron();
  }, 200);
}

async function restartElectron() {
  if (shuttingDown) return;

  if (!electronProcess) {
    startElectron();
    return;
  }

  restarting = true;
  const previous = electronProcess;
  const killTimer = setTimeout(() => previous.kill('SIGKILL'), 3000);
  killTimer.unref();

  await new Promise((resolve) => {
    previous.once('exit', resolve);
    previous.kill('SIGTERM');
  });

  clearTimeout(killTimer);
  restarting = false;

  if (!shuttingDown) startElectron();
}

async function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(restartTimer);

  if (electronProcess) {
    electronProcess.kill('SIGTERM');
    electronProcess = null;
  }

  await Promise.allSettled([
    ...electronMainContexts.map((buildContext) => buildContext.dispose()),
    server?.close(),
  ]);

  process.exit(code);
}

process.on('SIGINT', () => void shutdown(0));
process.on('SIGTERM', () => void shutdown(0));
