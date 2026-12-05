#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const REPO = 'ryon-solos/Hop-Bot';

function parseArgs(argv) {
  const options = {
    version: null,
    tag: null,
    notes: process.env.RELEASE_NOTES ?? '',
    output: 'release/update-manifest.json',
    baseUrl: null,
    versionCode: null,
    files: [],
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    switch (arg) {
      case '--version':
        options.version = argv[++index];
        break;
      case '--tag':
        options.tag = argv[++index];
        break;
      case '--notes':
        options.notes = argv[++index] ?? '';
        break;
      case '--output':
        options.output = argv[++index];
        break;
      case '--base-url':
        options.baseUrl = argv[++index];
        break;
      case '--version-code':
        options.versionCode = Number(argv[++index]);
        break;
      case '--help':
        printHelp();
        process.exit(0);
        break;
      default:
        if (arg.startsWith('--')) {
          throw new Error(`Unknown option: ${arg}`);
        }
        options.files.push(arg);
    }
  }

  return options;
}

function printHelp() {
  console.log(`Usage: node scripts/make-manifest.mjs [options] [artifacts...]

Builds release/update-manifest.json from the AppImage, deb and APK.

  --version <semver>     Release version (default: package.json version)
  --tag <vX.Y.Z>         GitHub tag (default: v<version>)
  --notes <text>         Short release notes (default: RELEASE_NOTES)
  --output <file>        Manifest path (default: release/update-manifest.json)
  --base-url <url>       Release download base URL
  --version-code <n>     Android versionCode (default: android/app/build.gradle)
`);
}

async function sha256(file) {
  const hash = createHash('sha256');
  await new Promise((resolve, reject) => {
    createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', resolve);
  });
  return hash.digest('hex');
}

async function packageVersion() {
  const raw = await import('node:fs/promises').then((fs) =>
    fs.readFile('package.json', 'utf8'),
  );
  return JSON.parse(raw).version;
}

async function androidVersionCode() {
  try {
    const raw = await import('node:fs/promises').then((fs) =>
      fs.readFile('android/app/build.gradle', 'utf8'),
    );
    const match = /versionCode\s+(\d+)/.exec(raw);
    return match ? Number(match[1]) : undefined;
  } catch {
    return undefined;
  }
}

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(directory, entry.name))
    .filter((file) => /\.(AppImage|deb|apk)$/i.test(file));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const version = options.version ?? (await packageVersion());
  const tag = options.tag ?? `v${version}`;
  const baseUrl =
    options.baseUrl ?? `https://github.com/${REPO}/releases/download/${tag}`;
  const files =
    options.files.length > 0 ? options.files : await collectFiles('release');
  const versionCode = options.versionCode ?? (await androidVersionCode());

  if (files.length === 0) {
    throw new Error('No AppImage, deb or APK artifacts found.');
  }

  const platforms = {};
  let skipped = [];
  for (const file of files) {
    const name = path.basename(file);
    if (/-debug\.apk$|unsigned/i.test(name)) {
      // Debug or unsigned APKs cannot be delivered as app updates; a
      // release-signed build is required before Android enters the manifest.
      skipped.push(name);
      continue;
    }
    const info = await stat(file);
    const artifact = {
      url: `${baseUrl}/${encodeURIComponent(name)}`,
      sha256: await sha256(file),
      size: info.size,
    };

    if (/\.AppImage$/i.test(file)) {
      platforms.linux = artifact;
    } else if (/\.deb$/i.test(file)) {
      platforms['linux-deb'] = artifact;
    } else if (/\.apk$/i.test(file)) {
      if (!versionCode) {
        throw new Error(
          'Android artifact found but no versionCode is available.',
        );
      }
      platforms.android = { ...artifact, versionCode };
    }
  }

  const manifest = {
    version,
    releasedAt: new Date(
      Number(process.env.SOURCE_DATE_EPOCH ?? 0) * 1000 || Date.now(),
    ).toISOString(),
    ...(options.notes.trim() ? { notes: options.notes.trim() } : {}),
    platforms,
  };

  await writeFile(options.output, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Wrote ${options.output} for ${version}`);
  for (const [platform, artifact] of Object.entries(platforms)) {
    console.log(`  ${platform}: ${artifact.sha256.slice(0, 12)}… ${artifact.size} bytes`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
