export interface ParsedVersion {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly string[];
}

const VERSION_PATTERN =
  /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Parses a semantic version, accepting an optional leading `v` and build
 * metadata. Throws on anything that is not `major.minor.patch`.
 */
export function parseVersion(input: string): ParsedVersion {
  const normalized = input.trim().replace(/^v/i, '');
  const match = VERSION_PATTERN.exec(normalized);

  if (!match) {
    throw new Error(`Invalid semantic version: "${input}"`);
  }

  const [, major = '', minor = '', patch = '', prerelease = ''] = match;

  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    prerelease: prerelease === '' ? [] : prerelease.split('.'),
  };
}

function compareIdentifiers(left: string, right: string): number {
  const leftIsNumeric = /^\d+$/.test(left);
  const rightIsNumeric = /^\d+$/.test(right);

  if (leftIsNumeric && rightIsNumeric) {
    const leftNumber = Number(left);
    const rightNumber = Number(right);
    if (leftNumber === rightNumber) return 0;
    return leftNumber < rightNumber ? -1 : 1;
  }

  // Numeric identifiers always have lower precedence than alphanumeric ones.
  if (leftIsNumeric) return -1;
  if (rightIsNumeric) return 1;

  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/**
 * Compares two semantic versions. Returns -1 when `left` is older, 0 when they
 * are equivalent, and 1 when `left` is newer. Build metadata is ignored.
 */
export function compareVersions(left: string, right: string): number {
  const a = parseVersion(left);
  const b = parseVersion(right);

  for (const part of ['major', 'minor', 'patch'] as const) {
    if (a[part] === b[part]) continue;
    return a[part] < b[part] ? -1 : 1;
  }

  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0;
  if (a.prerelease.length === 0) return 1;
  if (b.prerelease.length === 0) return -1;

  const longest = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < longest; index += 1) {
    const aIdentifier = a.prerelease[index];
    const bIdentifier = b.prerelease[index];

    if (aIdentifier === undefined) return -1;
    if (bIdentifier === undefined) return 1;

    const result = compareIdentifiers(aIdentifier, bIdentifier);
    if (result !== 0) return result;
  }

  return 0;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  return compareVersions(candidate, current) > 0;
}
