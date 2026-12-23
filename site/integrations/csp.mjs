// @ts-check
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Writes one Content-Security-Policy into every built page.
 *
 * Astro has its own CSP option, but it does not support <ClientRouter />. The
 * router changes pages inside one document, and that document keeps the policy
 * of the page the visit started on. So each page has to allow the inline
 * scripts of all pages, and all pages carry the same policy.
 *
 * `astro build` only: the dev server injects inline scripts of its own.
 * A <meta> policy cannot set frame-ancestors; CloudFront's X-Frame-Options
 * does that job.
 */

/** @param {string[]} hashes */
const policy = (hashes) =>
  [
    "default-src 'self'",
    `script-src ${["'self'", ...hashes].join(' ')}`,
    // Style attributes and the router's animations. Inline CSS cannot run code.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "media-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');

// A quoted value may contain ">", so attributes are matched quote by quote.
const ATTRS = `(?:"[^"]*"|'[^']*'|[^"'>])*`;
// Comments and the insides of <script>, <style>, <title> and <textarea> are not markup.
const TAGS = new RegExp(
  `<!--[\\s\\S]*?-->|<(script|style|title|textarea)\\b(${ATTRS})>([\\s\\S]*?)</\\1\\s*>|<[a-z][^\\s/>]*(${ATTRS})>`,
  'gi',
);
const ATTR = /([^\s"'=/]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"']+))?/g;

/**
 * What a policy has to know about one page.
 * @param {string} html
 */
export function inspect(html) {
  /** @type {Set<string>} */
  const hashes = new Set();
  /** @type {string[]} */
  const problems = [];

  for (const [tag, name, blockAttrs, body, plainAttrs] of html.matchAll(TAGS)) {
    if (tag.startsWith('<!--')) continue;
    const attrs = new Map(
      [...(blockAttrs ?? plainAttrs ?? '').matchAll(ATTR)].map(([, key, value = '']) => [
        key.toLowerCase(),
        value.replace(/^["']|["']$/g, ''),
      ]),
    );
    const start = tag.slice(0, 80);
    for (const [key, value] of attrs) {
      if (/^on[a-z]/.test(key)) problems.push(`inline event handler ${key}: ${start}`);
      if (/^\s*javascript:/i.test(value)) problems.push(`javascript: address in ${key}: ${start}`);
    }
    if (name?.toLowerCase() === 'script' && !attrs.has('src')) {
      // The browser hashes the text after turning every line ending into \n.
      const text = body.replace(/\r\n?/g, '\n');
      hashes.add(`'sha256-${createHash('sha256').update(text).digest('base64')}'`);
    }
  }
  return { hashes, problems };
}

/**
 * Puts the policy at the top of <head>, where it covers everything after it.
 * @param {string} html
 * @param {string} content
 */
export function insert(html, content) {
  const place = /<head\b[^>]*>\s*(?:<meta charset=[^>]*>)?/i.exec(html);
  const firstScript = html.search(/<script\b/i);
  if (!place || (firstScript >= 0 && firstScript < place.index)) return null;
  const at = place.index + place[0].length;
  return `${html.slice(0, at)}<meta http-equiv="content-security-policy" content="${content}">${html.slice(at)}`;
}

/** @returns {import('astro').AstroIntegration} */
export default function csp() {
  return {
    name: 'csp',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const files = (await readdir(root, { recursive: true }))
          .filter((file) => file.endsWith('.html'))
          .map((file) => join(root, file));
        const pages = await Promise.all(
          files.map(async (file) => {
            const html = await readFile(file, 'utf8');
            return { file, html, ...inspect(html) };
          }),
        );

        const problems = pages.flatMap((page) =>
          page.problems.map((problem) => `${relative(root, page.file)}: ${problem}`),
        );
        // Sorted, so the same scripts always give the same bytes.
        const hashes = [...new Set(pages.flatMap((page) => [...page.hashes]))].sort();
        const content = policy(hashes);

        for (const page of pages) {
          const name = relative(root, page.file);
          const html = insert(page.html, content);
          if (html === null) {
            problems.push(`${name}: no <head> before the first script`);
            continue;
          }
          await writeFile(page.file, html);
          // Read back what will be published instead of trusting the steps above.
          const written = await readFile(page.file, 'utf8');
          const inForce = /content-security-policy" content="([^"]*)"/.exec(written)?.[1] ?? '';
          for (const hash of inspect(written).hashes) {
            if (!inForce.includes(hash)) problems.push(`${name}: inline script without a hash ${hash}`);
          }
        }

        if (problems.length > 0) {
          throw new Error(`Content-Security-Policy would break these pages:\n  ${problems.join('\n  ')}`);
        }
        logger.info(`${pages.length} pages, ${hashes.length} inline script(s) allowed by hash`);
      },
    },
  };
}
