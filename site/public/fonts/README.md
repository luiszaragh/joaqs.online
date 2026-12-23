# Fonts

The face here is licensed under the SIL Open Font License 1.1, which permits
redistribution and self-hosting. This file carries the required attribution.

| File | Face | Source |
|---|---|---|
| `ibm-plex-mono-400-latin.woff2` | IBM Plex Mono, regular, Latin subset | [github.com/IBM/plex](https://github.com/IBM/plex) |

**IBM Plex Mono** — Copyright 2017 IBM Corp. Licensed under SIL OFL 1.1.

Full licence text: <https://openfontlicense.org/>

It was taken from the Google Fonts CDN as the Latin subset only, then
committed here so the site serves it from its own origin (DECISIONS.md #30).
Nothing was modified.

IBM Plex Mono is used for code only.

## Changes

- **Source Serif 4 was removed** with the redesign (DECISIONS.md #65): no page
  uses a serif any more, so the file was dead weight.
- **Barlow is planned and not yet added.** It is the design's face. Until its
  woff2 files are added here and declared in `src/styles/fonts.css`, the site
  falls back to the system condensed faces listed in `--font-body`.

## Why the subset matters

The full families ship Cyrillic, Greek, Vietnamese and Latin-Extended ranges.
This site renders none of them — the widest characters it uses are `é`, en and
em dashes, the middle dot and curly quotes, all inside the Latin range. Serving
the other subsets would roughly triple the download for glyphs no page contains.
