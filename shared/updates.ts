export const UPDATE_REPO = 'ryon-solos/Hop-Bot';
export const UPDATE_MANIFEST_URL = `https://github.com/${UPDATE_REPO}/releases/latest/download/update-manifest.json`;

export type UpdatePlatform = 'linux' | 'linux-deb' | 'android' | 'win32';

export interface UpdateArtifact {
  readonly url: string;
  readonly sha256: string;
  readonly size?: number;
  readonly versionCode?: number;
}

export interface UpdateManifest {
  readonly version: string;
  readonly releasedAt: string;
  readonly notes?: string;
  readonly platforms: Partial<Record<UpdatePlatform, UpdateArtifact>>;
}

export type UpdateStatus =
  | { readonly kind: 'unsupported'; readonly message: string }
  | { readonly kind: 'current'; readonly version: string }
  | {
      readonly kind: 'available';
      readonly version: string;
      readonly notes?: string;
      readonly url: string;
      readonly sha256: string;
      readonly size?: number;
      readonly canAutoInstall: boolean;
    }
  | { readonly kind: 'error'; readonly message: string };

export interface DownloadProgress {
  readonly received: number;
  readonly total: number;
}

const SHA256 = /^[a-f0-9]{64}$/i;

export function parseVersion(
  value: string,
): { parts: number[]; prerelease: string | null } | null {
  const match = /^v?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
    value.trim(),
  );
  if (!match) return null;
  return {
    parts: (match[1] ?? '').split('.').map((part) => Number(part)),
    prerelease: match[2] ?? null,
  };
}

export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return 0;

  const length = Math.max(left.parts.length, right.parts.length);
  for (let index = 0; index < length; index += 1) {
    const l = left.parts[index] ?? 0;
    const r = right.parts[index] ?? 0;
    if (l !== r) return l > r ? 1 : -1;
  }

  if (left.prerelease === right.prerelease) return 0;
  if (left.prerelease === null) return 1;
  if (right.prerelease === null) return -1;
  return left.prerelease > right.prerelease ? 1 : -1;
}

export function isUpdateAvailable(
  current: string,
  manifest: UpdateManifest,
): boolean {
  return compareVersions(manifest.version, current) > 0;
}

export function parseManifest(value: unknown): UpdateManifest | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;

  if (typeof record.version !== 'string' || !parseVersion(record.version)) {
    return null;
  }
  if (
    typeof record.releasedAt !== 'string' ||
    Number.isNaN(Date.parse(record.releasedAt))
  ) {
    return null;
  }
  if (record.notes !== undefined && typeof record.notes !== 'string') {
    return null;
  }

  const rawPlatforms = record.platforms;
  if (!rawPlatforms || typeof rawPlatforms !== 'object') return null;

  const platforms: Partial<Record<UpdatePlatform, UpdateArtifact>> = {};
  for (const platform of ['linux', 'linux-deb', 'android', 'win32'] as const) {
    const artifact = (rawPlatforms as Record<string, unknown>)[platform];
    if (artifact === undefined) continue;
    const parsed = parseArtifact(artifact);
    if (!parsed) return null;
    platforms[platform] = parsed;
  }

  if (Object.keys(platforms).length === 0) return null;

  return {
    version: record.version,
    releasedAt: record.releasedAt,
    ...(typeof record.notes === 'string' ? { notes: record.notes } : {}),
    platforms,
  };
}

function parseArtifact(value: unknown): UpdateArtifact | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (typeof record.url !== 'string' || !isHttpsUrl(record.url)) return null;
  if (typeof record.sha256 !== 'string' || !SHA256.test(record.sha256)) {
    return null;
  }
  if (
    record.size !== undefined &&
    (typeof record.size !== 'number' ||
      !Number.isFinite(record.size) ||
      record.size <= 0)
  ) {
    return null;
  }
  if (
    record.versionCode !== undefined &&
    (typeof record.versionCode !== 'number' ||
      !Number.isInteger(record.versionCode) ||
      record.versionCode <= 0)
  ) {
    return null;
  }

  return {
    url: record.url,
    sha256: record.sha256.toLowerCase(),
    ...(record.size !== undefined ? { size: record.size } : {}),
    ...(record.versionCode !== undefined
      ? { versionCode: record.versionCode }
      : {}),
  };
}

export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function resolveUpdateStatus(
  currentVersion: string,
  manifest: UpdateManifest,
  platform: UpdatePlatform,
  canAutoInstall: boolean,
): UpdateStatus {
  if (!isUpdateAvailable(currentVersion, manifest)) {
    return { kind: 'current', version: currentVersion };
  }

  const artifact = manifest.platforms[platform];
  if (!artifact) {
    return {
      kind: 'unsupported',
      message: `Hop ${manifest.version} has no build for ${platform} yet.`,
    };
  }

  return {
    kind: 'available',
    version: manifest.version,
    ...(manifest.notes ? { notes: manifest.notes } : {}),
    url: artifact.url,
    sha256: artifact.sha256,
    ...(artifact.size !== undefined ? { size: artifact.size } : {}),
    canAutoInstall,
  };
}

export function resolveManifestUrl(
  manifestUrl: string,
  artifactUrl: string,
): string {
  try {
    return new URL(artifactUrl, manifestUrl).toString();
  } catch {
    return artifactUrl;
  }
}
