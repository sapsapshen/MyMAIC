/**
 * Re-vendors islandcn from its shadcn registry items into src/lib/island.
 * Usage: node scripts/vendor-island.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ITEMS = [
  { name: 'island-core', url: 'https://islandcn.dev/r/island-core.json', dir: 'src/lib/island', strip: 'lib/island/' },
  {
    name: 'island-content',
    url: 'https://islandcn.dev/r/island-content.json',
    dir: 'src/lib/island/content',
    strip: 'components/islandcn/',
    // glyphs.tsx wraps @hugeicons and glyph.tsx types itself against it; MyMAIC draws its icons
    // with lucide-react in src/components/island, so the upstream icon set stays upstream.
    skip: ['glyphs.tsx', 'glyph.tsx'],
  },
];
// Provenance records, not upstream source: this script never rewrites them.
const KEEP = new Set(['VENDORED.md', 'LICENSE.islandcn.md']);

for (const item of ITEMS) {
  const response = await fetch(item.url);
  if (!response.ok) throw new Error(`${item.name}: registry returned ${response.status}.`);
  const payload = await response.json();
  if (payload.name !== item.name) throw new Error(`${item.name}: registry returned "${payload.name}".`);

  const root = path.join(process.cwd(), item.dir);
  let written = 0;
  for (const file of payload.files) {
    const relative = file.path.replace(new RegExp(`^${item.strip}`), '');
    if (KEEP.has(relative) || item.skip?.includes(relative)) continue;
    const target = path.join(root, relative);
    if (!target.startsWith(root + path.sep)) {
      throw new Error(`${item.name}: registry path escapes the target directory: ${file.path}`);
    }
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.content ?? '', 'utf8');
    written += 1;
  }
  console.log(`vendored ${written} ${item.name} files into ${root}`);
}
