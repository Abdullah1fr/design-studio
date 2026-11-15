// build-asset-index.mjs — scans public/asset-libs/*/manifest.json and writes
// public/asset-libs/index.json (a tiny list the editor loads first; each
// library's own manifest is fetched lazily when its tab is opened).
//
// Adding a library = drop a folder with a manifest.json (+ its files) under
// public/asset-libs/ and run:  node scripts/build-asset-index.mjs
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(process.cwd(), 'public', 'asset-libs')
const libs = []
for (const name of readdirSync(ROOT, { withFileTypes: true })) {
  if (!name.isDirectory()) continue
  const mf = join(ROOT, name.name, 'manifest.json')
  if (!existsSync(mf)) continue
  const m = JSON.parse(readFileSync(mf, 'utf8'))
  libs.push({
    id: m.id,
    name: m.name,
    author: m.author,
    source: m.source,
    license: m.license,
    licenseUrl: m.licenseUrl,
    attribution: m.attribution, // 'none-required' | 'required'
    attributionText: m.attributionText,
    kind: m.kind,
    count: m.count,
    categories: m.categories,
    manifest: `${m.id}/manifest.json`,
  })
}
libs.sort((a, b) => a.name.localeCompare(b.name))
writeFileSync(join(ROOT, 'index.json'), JSON.stringify({ version: 1, libraries: libs }))
console.log(`asset-libs index: ${libs.length} librar${libs.length === 1 ? 'y' : 'ies'} → ${libs.map((l) => l.id).join(', ')}`)
