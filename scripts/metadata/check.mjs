/**
 * Image metadata gate. Runs in ci.yml, blocking. DECISIONS.md #41(b).
 *
 *     node scripts/metadata/check.mjs site/public site/src
 *
 * A phone photo carries the GPS position and the time it was taken. Publishing
 * one from a client's server room would publish where that room is, so images
 * are stripped before they are committed and this proves it. No dependencies:
 * it only walks the container format and never decodes a pixel.
 *
 * It fails closed. An image it cannot read is a failure, not a pass.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const IMAGE = /^\.(png|jpe?g|webp|avif|gif|hei[cf]|tiff?)$/i;

// caBX is a C2PA "content credential", which can name the author and the tool.
const PNG_CHUNKS = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'caBX']);
// Text the AWS certification badges arrive with from Credly: the signed credential
// that lets anyone verify them (the holder is stored as a hash), and the date
// ImageMagick made the file. Neither says anything about a place or a person.
const PNG_TEXT_ALLOWED = new Set(['openbadgecredential', 'date:create', 'date:modify']);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// APP2 is left out on purpose: it is the colour profile.
const JPEG_SEGMENTS = new Map([
  [0xe1, 'APP1 (EXIF or XMP)'],
  [0xeb, 'APP11 (content credentials)'],
  [0xed, 'APP13 (IPTC)'],
  [0xfe, 'comment'],
]);

function inspectPng(data) {
  const found = [];
  for (let at = 8; at + 8 <= data.length; ) {
    const length = data.readUInt32BE(at);
    const type = data.toString('latin1', at + 4, at + 8);
    if (PNG_CHUNKS.has(type)) {
      // The keyword says what it is ("Software", "Comment"); never print the value.
      const body = data.subarray(at + 8, at + 8 + length);
      const keyword = type.endsWith('Xt') ? body.toString('latin1', 0, Math.max(0, body.indexOf(0))) : '';
      if (!PNG_TEXT_ALLOWED.has(keyword)) found.push(keyword ? `${type} "${keyword}"` : type);
    }
    if (type === 'IEND') return found;
    at += 12 + length;
  }
  throw new Error('no end marker, the file is damaged');
}

function inspectJpeg(data) {
  const found = [];
  for (let at = 2; at + 4 <= data.length; ) {
    if (data[at] !== 0xff) throw new Error(`expected a marker at byte ${at}`);
    const marker = data[at + 1];
    if (marker === 0xff) { at += 1; continue; } // padding
    if (marker === 0xda) return found; // pixels start here
    if (JPEG_SEGMENTS.has(marker)) found.push(JPEG_SEGMENTS.get(marker));
    at += 2 + data.readUInt16BE(at + 2);
  }
  throw new Error('no image data, the file is damaged');
}

function inspectWebp(data) {
  const found = [];
  for (let at = 12; at + 8 <= data.length; ) {
    const type = data.toString('latin1', at, at + 4);
    const length = data.readUInt32LE(at + 4);
    if (type === 'EXIF' || type === 'XMP ') found.push(type.trim());
    at += 8 + length + (length % 2);
  }
  return found;
}

// By content, not by extension: a renamed photo is still a photo.
function inspect(data) {
  if (data.subarray(0, 8).equals(PNG_SIGNATURE)) return inspectPng(data);
  if (data[0] === 0xff && data[1] === 0xd8) return inspectJpeg(data);
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return inspectWebp(data);
  throw new Error('this check only reads PNG, JPEG and WebP, convert it or extend the check');
}

const roots = process.argv.slice(2);
if (roots.length === 0) {
  console.error('usage: node scripts/metadata/check.mjs <folder> [folder...]');
  process.exit(2);
}

const failures = [];
let checked = 0;

for (const root of roots) {
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !IMAGE.test(extname(entry.name))) continue;
    const path = join(entry.parentPath, entry.name);
    checked++;
    try {
      const found = inspect(readFileSync(path));
      if (found.length > 0) failures.push(`${path}: ${[...new Set(found)].join(', ')}`);
    } catch (error) {
      failures.push(`${path}: ${error.message}`);
    }
  }
}

// Zero images means the folders moved, and the gate would pass for ever after.
if (checked === 0) failures.push(`no images found under ${roots.join(', ')}`);

if (failures.length > 0) {
  console.error(`${failures.length} image problem(s):\n`);
  for (const failure of failures) console.error(`  ${failure}`);
  console.error('\nStrip the metadata before committing. See scripts/README.md.');
  process.exit(1);
}

console.log(`${checked} images, none carries photo metadata.`);
