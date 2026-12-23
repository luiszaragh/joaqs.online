# scripts

| Folder | Runs |
|---|---|
| `corpus/` | on every site build |
| `links/`, `lambda/`, `metadata/` | in `ci.yml`, blocking |
| `portrait/`, `capstone/`, `og/` | by hand, on a laptop |

## `portrait/` — the graduation photograph and its ASCII variant

`prepare-web.mjs` produces the committed web copy (`site/src/assets/graduation.jpg`):
EXIF-stripped — verified, not assumed — and resized to display resolution, per
DECISIONS.md #47. The original in `source/` stays gitignored and never ships.

### the ASCII portrait (currently unrendered — #47)

Tuned locally against the source photograph, then the finished `.txt` is
committed and rendered in a `<pre>`. DECISIONS.md #41, #44, #45.

**The source photograph never enters this repository.** `scripts/portrait/source/`
and image files directly under `scripts/portrait/` are gitignored. The face is
never published in any form — that is the entire point of the ASCII treatment,
and it also sidesteps appearance bias.

Requirements the generator output has to meet:

- Real selectable text, monochrome, no colour spans
- A real `alt` on the `<pre>` — `"ASCII portrait of Luis at his 2026 graduation"` —
  because a screen reader reading 2,000 punctuation characters is a disaster
- A narrower character-width variant for viewports under ~640px; ASCII art does
  not reflow

## `corpus/` — the chatbot corpus builder

Reads `site/src/data/profile.ts` and `posts.ts` and emits
`site/public/corpus.json`, which `astro build` copies into `dist/` and
site.yml's existing S3 sync publishes. The Lambda fetches it on cold start.

Wired as the site's `prebuild` script, so it regenerates on every build whether
or not anyone remembers — one source of truth, and drift is impossible rather
than merely discouraged. DECISIONS.md #20, #29, #33; ADR-0004.

It **fails the build if the corpus exceeds 120 kB**. Context stuffing is only
defensible while everything fits in the prompt; the gate is there so that
boundary is enforced rather than assumed.

## `photos/` — capstone install photos (post-launch)

`photos/original/` is gitignored. Every phone photo carries GPS coordinates and
a timestamp; publishing one geotags a real client's server room to the metre.
That they are stripped is a **CI gate** (`metadata/` below), because manual
steps get forgotten.
Each image is also reviewed by hand for device labels, monitors, hostnames,
badges and faces. DECISIONS.md #41(b).

## `metadata/`: the image metadata check (CI gate)

Fails if a PNG, JPEG or WebP carries EXIF, XMP, IPTC or a text comment, or if it
cannot be read. The AWS badges are allowed their signed credential, which is how
anyone can verify them. Blocking, in `ci.yml`. To strip an image, re-save it with
sharp, which drops all metadata unless told otherwise.

```bash
node scripts/metadata/check.mjs site/public site/src
```

## `lambda/`: the chatbot's offline tests (CI gate)

Runs the real `lambda/index.mjs` against a fake AWS SDK. No credentials, network
or `node_modules`. Blocking in `ci.yml`, and again in `lambda.yml` before a deploy.

```bash
node scripts/lambda/logic-test.mjs
```

## `links/` — the internal link checker (CI gate)

Resolves every root-relative link in `site/dist` the way a static host does —
`/` becomes `index.html`, `/blog/` becomes `blog/index.html` — and verifies any
fragment exists as an `id`. It checks the files the stylesheets load as well.
Blocking, in `ci.yml`.

It exists because **lychee cannot do this**. Given `--root-dir`, lychee resolves
`/#about` to the `site/dist` *directory* and looks for an anchor inside it;
directories have no anchors, so all nine sidebar links report "cannot find
fragment". There is no index-file option — `--fallback-extensions` only applies
to paths that do not exist, and that one does.

So the two split the work: this owns internal links, lychee owns external URLs
and the markdown docs. `lychee.toml` excludes exactly the pattern it cannot
resolve and points here.

```bash
node scripts/links/check.mjs site/dist
```
