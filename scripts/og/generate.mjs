/**
 * Generates the site's Open Graph card. DECISIONS.md #38 — one static image
 * for the whole site, not per-page generation. This link gets pasted into
 * LinkedIn posts, applications and DMs, and a link with no preview card looks
 * broken before anyone has clicked it.
 *
 * Local-only. Run it, look at it, commit the PNG:
 *
 *     node scripts/og/generate.mjs
 *
 * The card is a portrait of the site, so it has to be redrawn whenever the
 * site stops looking like it. The first version drew a title bar and a
 * File/View/Help menu — chrome that #46, #47 and #51 removed — and it kept
 * being handed to recruiters for weeks afterwards, because nothing about a
 * stale preview image is visible from inside the repo.
 *
 * NOTHING HERE IS TYPED TWICE. The role and the line under it come from the
 * same module the page renders (#20's rule, applied to the preview card). A
 * card still naming the old job would be a small public lie that no test could
 * catch. The one exception is the name, which is drawn lettering (#65) and is
 * checked against profile.ts before it is used.
 *
 * Uses sharp, which the Astro site already depends on. Colours are the hex
 * equivalents of tokens.css, because SVG rasterisers do not universally
 * understand oklch(); if the palette changes, change both.
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../site/public/og.png');

// sharp is a dependency of the Astro site, not of this directory, and Node
// resolves modules from the importing file's location rather than the working
// directory. Run `npm install` in site/ first if this throws.
const require = createRequire(resolve(here, '../../site/package.json'));
const sharp = require('sharp');

// Imported as .ts directly via Node's type stripping, the same way
// scripts/corpus/build.mjs reads them (Node >= 22.18; .nvmrc pins 24).
const { profile } = await import(new URL('../../site/src/data/profile.ts', import.meta.url).href);

/**
 * XML-escape anything interpolated into the SVG below.
 *
 * Not optional and not defensive: any value may hold an
 * ampersand, and a bare one is a parse error, not a rendering quirk. The previous
 * version wrote `&amp;` by hand because the string was typed here; now that the
 * text comes from the data files, every value has to be escaped on the way in
 * or the next apostrophe or ampersand anyone adds breaks image generation.
 */
const xml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

// The night palette of tokens.css, and the wheel's gold.
const paper = '#0b0707';
const ink = '#eae7e4';
const ink2 = '#a89f9b';
const gold = '#e6ae3c';
const goldHi = '#fff0b8';
const goldLo = '#8f5a14';
const goldLine = '#241303';

// Barlow, the site's face, is not in the repository yet; this is the same
// fallback order as --font-body, so the card resolves like the page does.
const sans = "Barlow, Bahnschrift, 'DIN Alternate', 'Roboto Condensed', 'Segoe UI', sans-serif";

// The name is drawn, not typeset: the site's own cut lettering, one path per
// letter. It can only spell this name, so refuse to draw a stale one.
if (profile.name !== 'Luis Zara') {
  throw new Error(`the lettering spells "Luis Zara", profile.name is "${profile.name}"`);
}
const glyph = {
  L: 'M0 0H46V192H98L122 156V200H12V16Z',
  U: 'M0 0H46V160L62 191H86L102 162V11L90 0H122L111 11V166L90 200H46L12 162V16Z',
  I: 'M0 0H46V200L12 180V16Z',
  S: 'M34 0H106V52L84 8H48L40 22V44L112 126V172L86 200H4V146L28 192H70L78 180V160L6 78V28Z',
  Z: 'M8 0H112L44 192H88L112 146V200H-2L66 8H30L8 50Z',
  A: 'M62 0H78L138 200L97 182L85 142H29L14 200H2ZM32 134H82L56 48Z',
  R: 'M0 0H88L114 24V76L92 101H78L136 200L92 184L46 106V200L12 180V16ZM46 8V93H72L81 82V19L72 8Z',
};
// [letter, x] in a 1060 x 200 box.
const nameShapes = [
  ['L', 0], ['U', 140], ['I', 290], ['S', 356],
  ['Z', 528], ['A', 640], ['R', 792], ['A', 922],
]
  .map(([letter, x]) => `<path transform="translate(${x} 0)" fill-rule="evenodd" d="${glyph[letter]}"/>`)
  .join('');

// The wheel, in its own box centred on 0,0: ring 128/110.5, eight bars 14.4
// wide, eight balls of radius 31.9 at 181.6, hub 28.7.
const turns = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => i * 45);
const ring =
  'M0-128A128 128 0 1 1 0 128 128 128 0 1 1 0-128Z' +
  'M0-110.5A110.5 110.5 0 1 0 0 110.5 110.5 110.5 0 1 0 0-110.5Z';
const bars = turns
  .map((a) => `<path transform="rotate(${a})" d="M-7.2-20H7.2V-156H-7.2Z"/>`)
  .join('');
const body = `${bars}<path fill-rule="evenodd" d="${ring}"/>`;
// Each ball is lit from the top left whatever its angle, so the centres are
// computed instead of rotating one finished ball.
const ball = (x, y, r) => `
    <circle cx="${x}" cy="${y}" r="${r}" fill="${goldLo}"/>
    <circle cx="${x - 3}" cy="${y - 3.1}" r="${r * 0.86}" fill="${gold}"/>
    <circle cx="${x - r * 0.33}" cy="${y - r * 0.37}" r="${r * 0.23}" fill="${goldHi}"/>
    <circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${goldLine}" stroke-width="3.5"/>`;
const balls = turns
  .map((a) => {
    const t = (a * Math.PI) / 180;
    return ball(+(181.6 * Math.sin(t)).toFixed(2), +(-181.6 * Math.cos(t)).toFixed(2), 31.9);
  })
  .join('');

const certs = profile.certifications.earned.map((c) => c.code).join(', ');
const line = `${certs ? 'AWS-certified. ' : ''}${profile.availability}.`;

const LEFT = 68;
const NAME_WIDTH = 548;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${paper}"/>

  <g transform="translate(${LEFT} 204) scale(${NAME_WIDTH / 1060})" fill="${ink}">${nameShapes}</g>
  <text x="${LEFT}" y="388" font-family="${sans}" font-size="42" font-weight="600" fill="${ink}">${xml(profile.role)}</text>
  <text x="${LEFT}" y="436" font-family="${sans}" font-size="24" fill="${ink2}">${xml(line)}</text>

  <!-- the wheel, whole, at the right side -->
  <g transform="translate(914 315) scale(1.1)">
    <!-- dark outline first, gold on top, so the joins stay one piece of metal -->
    <g fill="none" stroke="${goldLine}" stroke-width="7" stroke-linejoin="round">${body}</g>
    <g fill="${gold}">${body}</g>
    ${ball(0, 0, 28.7)}
    ${balls}
  </g>
</svg>`;

mkdirSync(dirname(out), { recursive: true });

const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
writeFileSync(out, png);

const meta = await sharp(png).metadata();
console.log(`wrote ${out}`);
console.log(`${meta.width}x${meta.height}, ${(png.length / 1024).toFixed(1)} kB`);
console.log(`lines drawn: ${profile.role} / ${line}`);
console.log('\nLook at it. It is a portrait of the site, and only your eyes can');
console.log('tell you whether it still resembles one.');
