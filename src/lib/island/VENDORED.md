# Vendored: islandcn (`island-core` + `island-content`)

- Upstream: https://github.com/opencoredev/islandcn (MIT, see `LICENSE.islandcn.md`)
- Docs: https://islandcn.dev/docs/installation · engine guide in `README.md`
- Fetched 2026-11-16 from the shadcn registry items `island-core` (25 files → `./`)
  and `island-content` (6 files → `./content/`).

Do not edit these files by hand — a refresh overwrites them. The engine is
React/ReactDOM-only (no npm dependencies, no Tailwind, no animation library), so it
ships as source rather than through the shadcn CLI: this repo has no
`components.json`, and `shadcn init` would pull a Tailwind v4 + shadcn token layer
into the existing `--c-*` design system.

`content/glyph.tsx` and `content/glyphs.tsx` are deliberately not vendored — they
wrap `@hugeicons`, and MyMAIC draws island icons with the `lucide-react` it already
depends on (see `src/components/island/icon.tsx`).

Refresh with:

```bash
node scripts/vendor-island.mjs
```

`README.md` is upstream's engine documentation, kept verbatim; it is not MyMAIC
documentation. App-level island code lives in `src/components/island/`.
