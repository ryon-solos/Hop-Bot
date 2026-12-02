import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig, type Plugin } from 'vitest/config';
import { createEphemeralToken } from './shared/live-token.ts';
import {
  describeTokenError,
  tokenFailure,
  type LiveTokenResult,
} from './shared/live-token-result.ts';

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string };

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://generativelanguage.googleapis.com wss://generativelanguage.googleapis.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function productionCsp(): Plugin {
  return {
    name: 'hop-production-csp',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: CONTENT_SECURITY_POLICY,
          },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

function liveTokenDevProxy(apiKey: string | undefined): Plugin {
  return {
    name: 'hop-live-token-dev-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/live-token', async (request, response) => {
        if (request.method !== 'POST') {
          response.statusCode = 405;
          response.end();
          return;
        }

        response.setHeader('content-type', 'application/json');
        response.setHeader('cache-control', 'no-store');

        if (!apiKey?.trim()) {
          response.statusCode = 503;
          response.end(
            JSON.stringify(
              tokenFailure(
                'NO_KEY',
                'No Gemini API key found. Add GEMINI_API_KEY to .env.local and restart the dev server.',
              ),
            ),
          );
          return;
        }

        try {
          const token = await createEphemeralToken(apiKey);
          const result: LiveTokenResult = { ok: true, ...token };
          response.end(JSON.stringify(result));
        } catch (error) {
          response.statusCode = 502;
          response.end(JSON.stringify(describeTokenError(error)));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
  base: './',
  plugins: [react(), productionCsp(), liveTokenDevProxy(env.GEMINI_API_KEY)],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  };
});
