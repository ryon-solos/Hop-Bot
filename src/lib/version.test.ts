import { describe, expect, it } from 'vitest';
import { compareVersions, isNewerVersion, parseVersion } from './version';

describe('parseVersion', () => {
  it('parses a plain version', () => {
    expect(parseVersion('1.2.3')).toEqual({
      major: 1,
      minor: 2,
      patch: 3,
      prerelease: [],
    });
  });

  it('accepts a leading v and exposes prerelease identifiers', () => {
    expect(parseVersion('v2.0.0-beta.4')).toMatchObject({
      major: 2,
      minor: 0,
      patch: 0,
      prerelease: ['beta', '4'],
    });
  });

  it('ignores build metadata', () => {
    expect(parseVersion('1.0.0+ci.20261202').prerelease).toEqual([]);
  });

  it.each(['1.0', '1.0.0.0', 'banana', '', '1.0.0-'])(
    'rejects invalid version %j',
    (value) => {
      expect(() => parseVersion(value)).toThrow(/Invalid semantic version/);
    },
  );
});

describe('compareVersions', () => {
  it('orders patch releases', () => {
    expect(compareVersions('0.1.1', '0.1.0')).toBe(1);
    expect(compareVersions('0.1.0', '0.1.1')).toBe(-1);
  });

  it('treats v-prefixed versions as equal', () => {
    expect(compareVersions('v1.0.0', '1.0.0')).toBe(0);
  });

  it('puts releases above prereleases', () => {
    expect(compareVersions('1.0.0', '1.0.0-rc.1')).toBe(1);
    expect(compareVersions('1.0.0-rc.1', '1.0.0')).toBe(-1);
  });

  it('compares numeric prerelease identifiers numerically', () => {
    expect(compareVersions('1.0.0-beta.10', '1.0.0-beta.2')).toBe(1);
    expect(compareVersions('1.0.0-beta.2', '1.0.0-beta.2')).toBe(0);
  });

  it('orders alphanumeric identifiers lexically', () => {
    expect(compareVersions('1.0.0-alpha.beta', '1.0.0-beta')).toBe(-1);
    expect(compareVersions('1.0.0-beta', '1.0.0-alpha')).toBe(1);
  });

  it('puts numeric identifiers below alphanumeric ones', () => {
    expect(compareVersions('1.0.0-1', '1.0.0-alpha')).toBe(-1);
    expect(compareVersions('1.0.0-alpha', '1.0.0-1')).toBe(1);
  });

  it('treats a shorter prerelease as lower when prefixes match', () => {
    expect(compareVersions('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1);
  });

  it('ignores build metadata', () => {
    expect(compareVersions('1.0.0+build.7', '1.0.0+other')).toBe(0);
  });
});

describe('isNewerVersion', () => {
  it('is true only for strictly newer versions', () => {
    expect(isNewerVersion('0.2.0', '0.1.9')).toBe(true);
    expect(isNewerVersion('0.1.0', '0.1.0')).toBe(false);
    expect(isNewerVersion('0.0.9', '0.1.0')).toBe(false);
  });
});
