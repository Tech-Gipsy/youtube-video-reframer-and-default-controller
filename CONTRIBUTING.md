# Contributing

Issues and pull requests are welcome.

## Setup

```bash
npm install
```

Load `src/` in `chrome://extensions` → **Developer mode** → **Load unpacked**. After editing, click the
extension's reload icon and refresh YouTube.

Before opening a pull request, run:

```bash
npm run check   # must pass: ESLint + Prettier
npm run build   # must succeed
```

## Code standards

**Tooling is the source of truth:** ESLint (`eslint.config.js`) and Prettier (`.prettierrc.json`) are enforced in CI.
Run `npm run format` to fix formatting.

**Structure**

- One responsibility per file: `content/` (isolated world, DOM + CSS), `page/` (page world, YouTube player API),
  `popup/` (UI), `shared/` (settings schema).
- Settings defaults and keys live **only** in `src/shared/settings.js`. Don't redeclare them elsewhere.
- The page script has no `chrome.*` access. Pass values to it through the `data-reframer-*` attribute on `<html>`,
  and keep the attribute name in sync in both files.
- Plain scripts, no bundler: every file is an IIFE with `'use strict'` and exposes at most one global (`Reframer`).

**Style**

- `const` by default, `let` only when reassigned, never `var`. Strict equality (`===`).
- No magic numbers: tuning values go in a named, commented `Object.freeze({...})` constant at the top of the file.
- Every function has a short JSDoc comment saying _why_ or _what_, not restating the code.
- Small functions with early returns, no deep nesting.
- Name DOM classes and attributes with a `reframer-` prefix so they never clash with YouTube's.
- Fail safe: if something can't be measured (tainted canvas, dark frame, missing API), fall back to the less
  aggressive behaviour (less zoom, no quality change). Never throw into YouTube's page.

**Privacy and permissions**

- No network requests, analytics or remote code.
- Don't add permissions without a clear need explained in the PR.

**Releases**

1. Bump `version` in **both** `package.json` and `src/manifest.json` (the build fails if they differ).
2. Add an entry to `CHANGELOG.md`.
3. `REFRAMER_KEY=/path/to/bunroo-key.pem npm run build`, then attach the `dist/` files to a GitHub release tagged `vX.Y.Z`.
