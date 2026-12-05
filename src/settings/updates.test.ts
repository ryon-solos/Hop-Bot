import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  isUpdateAvailable,
  parseManifest,
  resolveManifestUrl,
  resolveUpdateStatus,
} from '../../shared/updates';

const digest = 'a'.repeat(64);

function manifest(overrides: Record<string, unknown> = {}) {
  return {
    version: '0.2.0',
    releasedAt: '2026-12-02T18:00:00Z',
    notes: 'A warmer voice.',
    platforms: {
      linux: {
        url: 'https://github.com/ryon-solos/Hop-Bot/releases/download/v0.2.0/Hop-0.2.0-x86_64.AppImage',
        sha256: digest,
        size: 123_456,
      },
      android: {
        url: 'https://github.com/ryon-solos/Hop-Bot/releases/download/v0.2.0/Hop-0.2.0.apk',
        sha256: digest,
        versionCode: 2,
      },
    },
    ...overrides,
  };
}

describe('version comparison', () => {
  it('orders releases numerically', () => {
    expect(compareVersions('0.2.0', '0.1.9')).toBe(1);
    expect(compareVersions('v1.0.0', '1.0')).toBe(0);
    expect(compareVersions('1.0.0', '2.0.0')).toBe(-1);
    expect(compareVersions('1.0.0-beta', '1.0.0')).toBe(-1);
    expect(compareVersions('not-a-version', '1.0.0')).toBe(0);
  });

  it('detects updates only above the current build', () => {
    expect(
      isUpdateAvailable('0.1.0', parseManifest(manifest())!),
    ).toBe(true);
    expect(
      isUpdateAvailable('0.2.0', parseManifest(manifest())!),
    ).toBe(false);
    expect(
      isUpdateAvailable('0.3.0', parseManifest(manifest())!),
    ).toBe(false);
  });
});

describe('manifest parsing', () => {
  it('accepts a complete manifest', () => {
    const parsed = parseManifest(manifest());
    expect(parsed?.version).toBe('0.2.0');
    expect(parsed?.platforms.linux?.sha256).toBe(digest);
    expect(parsed?.platforms.android?.versionCode).toBe(2);
  });

  it('rejects unsafe or incomplete data', () => {
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest(manifest({ version: 'latest' }))).toBeNull();
    expect(parseManifest(manifest({ platforms: {} }))).toBeNull();
    expect(
      parseManifest(
        manifest({
          platforms: {
            linux: { url: 'http://example.com/hop', sha256: digest },
          },
        }),
      ),
    ).toBeNull();
    expect(
      parseManifest(
        manifest({
          platforms: {
            linux: { url: 'https://example.com/hop', sha256: 'abc' },
          },
        }),
      ),
    ).toBeNull();
    expect(
      parseManifest(
        manifest({
          platforms: {
            android: {
              url: 'https://example.com/hop.apk',
              sha256: digest,
              versionCode: -1,
            },
          },
        }),
      ),
    ).toBeNull();
  });
});

describe('update status', () => {
  it('offers the platform artifact when newer', () => {
    const status = resolveUpdateStatus(
      '0.1.0',
      parseManifest(manifest())!,
      'linux',
      true,
    );
    expect(status).toMatchObject({
      kind: 'available',
      version: '0.2.0',
      canAutoInstall: true,
      size: 123_456,
    });
  });

  it('reports missing platforms and current installs', () => {
    expect(
      resolveUpdateStatus(
        '0.1.0',
        parseManifest(
          manifest({
            platforms: {
              linux: {
                url: 'https://example.com/hop',
                sha256: digest,
              },
            },
          }),
        )!,
        'android',
        true,
      ),
    ).toEqual({
      kind: 'unsupported',
      message: 'Hop 0.2.0 has no build for android yet.',
    });

    expect(
      resolveUpdateStatus(
        '0.2.0',
        parseManifest(manifest())!,
        'linux',
        true,
      ),
    ).toEqual({ kind: 'current', version: '0.2.0' });
  });

  it('resolves the deb artifact for package installs', () => {
    const parsed = parseManifest(
      manifest({
        platforms: {
          linux: {
            url: 'https://example.com/Hop.AppImage',
            sha256: digest,
          },
          'linux-deb': {
            url: 'https://example.com/Hop.deb',
            sha256: digest,
          },
        },
      }),
    );
    expect(parsed?.platforms['linux-deb']?.url).toBe(
      'https://example.com/Hop.deb',
    );
    expect(
      resolveUpdateStatus('0.1.0', parsed!, 'linux-deb', true),
    ).toMatchObject({
      kind: 'available',
      url: 'https://example.com/Hop.deb',
      canAutoInstall: true,
    });
  });

  it('resolves relative asset urls against the manifest', () => {
    expect(
      resolveManifestUrl(
        'https://example.com/releases/update-manifest.json',
        './Hop.AppImage',
      ),
    ).toBe('https://example.com/releases/Hop.AppImage');
  });
});
