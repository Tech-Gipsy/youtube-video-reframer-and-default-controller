#!/usr/bin/env node
/**
 * Build release artifacts into dist/:
 *   - youtube-video-reframer-v<version>.zip  (load unpacked / Chrome Web Store upload)
 *   - youtube-video-reframer-v<version>.crx  (signed, only when REFRAMER_KEY points to a .pem)
 *   - SHA256SUMS.txt
 *
 * Usage:  node scripts/build.mjs
 *         REFRAMER_KEY=/path/to/key.pem CHROME_PATH=/path/to/chrome node scripts/build.mjs
 *
 * No dependencies: the zip is written with node:zlib (Node 22.2+ for zlib.crc32).
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');
const NAME = 'youtube-video-reframer';

const { version } = JSON.parse(readFileSync(join(SRC, 'manifest.json'), 'utf8'));
const pkgVersion = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
if (version !== pkgVersion) {
  throw new Error(`Version mismatch: manifest ${version} vs package.json ${pkgVersion}`);
}

/** Recursively list files under a directory (sorted, for reproducible zips). */
function listFiles(dir) {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? listFiles(path) : [path];
    });
}

/** Minimal ZIP writer (deflate, no zip64). */
function createZip(files) {
  const DOS_DATE = (1 << 5) | 1; // 1980-01-01: fixed timestamp keeps builds reproducible
  const local = [];
  const central = [];
  let offset = 0;

  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const compressed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4); // version needed
    header.writeUInt16LE(0x0800, 6); // UTF-8 names
    header.writeUInt16LE(8, 8); // deflate
    header.writeUInt16LE(0, 10); // time
    header.writeUInt16LE(DOS_DATE, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    local.push(header, nameBuf, compressed);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4); // version made by
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt16LE(0, 12);
    entry.writeUInt16LE(DOS_DATE, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(compressed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBuf.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBuf);

    offset += header.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralBuf, end]);
}

function defaultChromePath() {
  const candidates =
    {
      win32: [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      ],
      darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
      linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
    }[process.platform] ?? [];
  return candidates.find(existsSync);
}

/** Sign src/ into a .crx with Chrome's own packer. */
function packCrx(keyPath, outFile) {
  const chrome = process.env.CHROME_PATH || defaultChromePath();
  if (!chrome) throw new Error('Chrome not found; set CHROME_PATH');
  execFileSync(chrome, [
    `--pack-extension=${SRC}`,
    `--pack-extension-key=${resolve(keyPath)}`,
    '--no-message-box',
  ]);
  renameSync(`${SRC}.crx`, outFile); // Chrome writes <dir>.crx next to the source dir
}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

// ---------------------------------------------------------------------------

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST);

const outputs = [];
const zipFile = join(DIST, `${NAME}-v${version}.zip`);
const files = listFiles(SRC).map((path) => ({
  name: relative(SRC, path).split(sep).join('/'),
  data: readFileSync(path),
}));
writeFileSync(zipFile, createZip(files));
outputs.push(zipFile);

const keyPath = process.env.REFRAMER_KEY;
if (keyPath) {
  const crxFile = join(DIST, `${NAME}-v${version}.crx`);
  packCrx(keyPath, crxFile);
  outputs.push(crxFile);
} else {
  console.log('REFRAMER_KEY not set: skipping signed .crx');
}

const sums = outputs.map((file) => `${sha256(file)}  ${relative(DIST, file)}`).join('\n');
writeFileSync(join(DIST, 'SHA256SUMS.txt'), `${sums}\n`);

console.log(`Built v${version}:`);
for (const file of outputs) console.log(`  ${relative(ROOT, file)}`);
