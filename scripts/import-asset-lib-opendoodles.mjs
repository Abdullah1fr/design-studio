// import-asset-lib-opendoodles.mjs — one-off importer that turns the raw
// Open Doodles download (Pablo Stanley, CC0) into a Design Studio asset
// library under public/asset-libs/opendoodles/.
//
// Usage: node scripts/import-asset-lib-opendoodles.mjs <dir-with-extracted-zips>
//   <dir> contains the folders: Illustrations, Compositions, Templates,
//   Website_Example (Source_Files is intentionally ignored: .psd/.ai/.sketch).
//
// What it does: copies every .svg, strips the XML prolog, Sketch generator
// comments, <title>/<desc> and inter-tag whitespace, then writes
// manifest.json (id, name, category, tags, file, w, h, bytes) and LICENSE.txt.
// Re-run `node scripts/build-asset-index.mjs` afterwards to refresh index.json.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync, rmSync } from 'node:fs'
import { join, basename, extname } from 'node:path'

const src = process.argv[2]
if (!src) {
  console.error('usage: node scripts/import-asset-lib-opendoodles.mjs <extracted-dir>')
  process.exit(1)
}
const OUT = join(process.cwd(), 'public', 'asset-libs', 'opendoodles')

const CATEGORIES = [
  { id: 'characters', label: 'Characters', from: 'Illustrations' },
  { id: 'scenes', label: 'Scenes', from: 'Compositions' },
  { id: 'extras', label: 'Extras', from: 'Website_Example' },
  { id: 'layouts', label: 'Layouts', from: 'Templates' },
]

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[—–_]+/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const clean = (t) =>
  t
    .replace(/^﻿/, '')
    .replace(/<\?xml[^>]*\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<title>[\s\S]*?<\/title>/g, '')
    .replace(/<desc>[\s\S]*?<\/desc>/g, '')
    .replace(/>\s+</g, '><')
    .trim()

const titleCase = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase())

rmSync(OUT, { recursive: true, force: true })
const items = []
for (const cat of CATEGORIES) {
  const dir = join(src, cat.from)
  const files = walk(dir).filter((f) => extname(f).toLowerCase() === '.svg').sort()
  mkdirSync(join(OUT, 'svg', cat.id), { recursive: true })
  const used = new Set()
  for (const f of files) {
    const raw = readFileSync(f, 'utf8')
    const vb = raw.match(/viewBox="\s*([\d.\-]+)[ ,]+([\d.\-]+)[ ,]+([\d.]+)[ ,]+([\d.]+)\s*"/)
    if (!vb) throw new Error(`no viewBox: ${f}`)
    const w = Math.round(parseFloat(vb[3]))
    const h = Math.round(parseFloat(vb[4]))
    let base = slug(basename(f, '.svg'))
    // Website_Example holds two sub-folders; keep names unique inside a category
    if (used.has(base)) base = `${base}-${used.size}`
    used.add(base)
    const svg = clean(raw)
    const rel = `svg/${cat.id}/${base}.svg`
    writeFileSync(join(OUT, rel), svg)
    const words = base.split('-').filter((w) => w && !/^\d+$/.test(w))
    items.push({
      id: `${cat.id}-${base}`,
      name: titleCase(base.replace(/-/g, ' ')),
      category: cat.id,
      tags: [...new Set([...words, cat.id])],
      file: rel,
      w,
      h,
      bytes: Buffer.byteLength(svg),
    })
  }
}

const manifest = {
  id: 'opendoodles',
  name: 'Open Doodles',
  author: 'Pablo Stanley',
  source: 'https://www.opendoodles.com/',
  license: 'CC0-1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  attribution: 'none-required',
  kind: 'illustration',
  categories: CATEGORIES.map(({ id, label }) => ({ id, label })),
  count: items.length,
  items,
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest))
writeFileSync(
  join(OUT, 'LICENSE.txt'),
  `Open Doodles — by Pablo Stanley
Source:  https://www.opendoodles.com/
License: CC0 1.0 Universal (public-domain dedication)
         https://creativecommons.org/publicdomain/zero/1.0/

Per https://opendoodles.com/about the illustrations are free for commercial and
personal use, no credit required, and may be copied, edited, remixed, shared or
redrawn for any purpose. Attribution is not required (but appreciated).

Included: the .svg files of the Illustrations, Compositions, Templates and
Website Example folders, cleaned (XML prolog, generator comments, <title>/<desc>
and inter-tag whitespace removed). The .psd/.ai/.sketch sources and the PNG/GIF
previews are not shipped.
Note: the "layouts" category uses Avenir Next / SF Pro for its text; on systems
without those fonts the browser falls back to a default sans-serif.
`
)
console.log(`opendoodles: ${items.length} svgs, ${(items.reduce((a, i) => a + i.bytes, 0) / 1e6).toFixed(2)} MB`)
