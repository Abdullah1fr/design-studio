// Downloads every catalog font from Google ONCE into public/fonts (self-hosting),
// then switches the app to use them. Run from the project root:
//
//     node scripts/download-fonts.mjs
//
// Safe to re-run (files already downloaded are skipped). Needs Node 18+ and internet.
// Output: public/fonts/css/<family>.css, public/fonts/files/*.woff2,
//         public/fonts/preload.css, public/fonts/manifest.json
// Keeps only the subsets we need (latin, latin-ext, arabic, vietnamese) to keep the size sane.

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const ROOT = process.cwd()
const OUT = path.join(ROOT, 'public', 'fonts')
const KEEP = new Set(['latin', 'latin-ext', 'arabic', 'vietnamese'])
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const slug = (f) => f.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const catalog = fs.readFileSync(path.join(ROOT, 'src/lib/fonts/catalog.ts'), 'utf8')
const fams = [...catalog.matchAll(/family:\s*'([^']+)',\s*label:[^}]*?weights:\s*'([^']+)'/g)].map((m) => ({ family: m[1], weights: m[2].split(',').join(';') }))
const hosting = fs.readFileSync(path.join(ROOT, 'src/lib/fonts/hosting.ts'), 'utf8')
const preloadQ = /PRELOAD_QUERY = '([^']+)'/.exec(hosting)?.[1] ?? ''
const preload = [...preloadQ.matchAll(/family=([^:&]+)/g)].map((m) => m[1].replace(/\+/g, ' '))
if (!fams.length) { console.error('Could not read the catalog.'); process.exit(1) }

fs.mkdirSync(path.join(OUT, 'css'), { recursive: true })
fs.mkdirSync(path.join(OUT, 'files'), { recursive: true })

async function get(url, binary, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } })
      if (r.status === 400 || r.status === 404) return null // family/axis doesn't exist at Google
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return binary ? Buffer.from(await r.arrayBuffer()) : await r.text()
    } catch (e) {
      if (i === tries) throw e
      await new Promise((res) => setTimeout(res, 800 * i))
    }
  }
}

const done = new Map() // gstatic url -> local file name
async function localFile(url, family) {
  if (done.has(url)) return done.get(url)
  const name = `${slug(family)}-${crypto.createHash('sha1').update(url).digest('hex').slice(0, 8)}.woff2`
  const dest = path.join(OUT, 'files', name)
  if (!fs.existsSync(dest) || fs.statSync(dest).size === 0) {
    const buf = await get(url, true)
    if (!buf) throw new Error('font file missing: ' + url)
    fs.writeFileSync(dest, buf)
  }
  done.set(url, name)
  return name
}

async function buildFamily(f) {
  // the exact axis first; if Google refuses it (some families have fewer weights), try the plain family
  const urls = [
    `https://fonts.googleapis.com/css2?family=${f.family.replace(/ /g, '+')}:wght@${f.weights}&display=swap`,
    `https://fonts.googleapis.com/css2?family=${f.family.replace(/ /g, '+')}&display=swap`,
  ]
  let css = null
  for (const u of urls) { css = await get(u, false); if (css) break }
  if (!css) return null
  const blocks = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)].map((m) => ({ subset: m[1], text: m[2] }))
  let use = blocks.filter((b) => KEEP.has(b.subset))
  if (!use.length) use = blocks
  const out = []
  for (const b of use) {
    const m = /url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/.exec(b.text)
    if (!m) continue
    const file = await localFile(m[1], f.family)
    out.push(`/* ${b.subset} */\n` + b.text.replace(m[1], `/fonts/files/${file}`))
  }
  return out.length ? out.join('\n') + '\n' : null
}

const ok = [], failed = []
const queue = [...fams]
let n = 0
async function worker() {
  while (queue.length) {
    const f = queue.shift()
    try {
      const css = await buildFamily(f)
      if (css) { fs.writeFileSync(path.join(OUT, 'css', slug(f.family) + '.css'), css); ok.push(f.family) }
      else failed.push(f.family + ' (not found at Google)')
    } catch (e) { failed.push(f.family + ' (' + e.message + ')') }
    if (++n % 25 === 0) console.log(`  ${n}/${fams.length}`)
  }
}
console.log(`Downloading ${fams.length} font families…`)
await Promise.all(Array.from({ length: 6 }, worker))

// preload.css = the families on the first-paint list, concatenated
const preloadCss = preload.filter((f) => ok.includes(f)).map((f) => fs.readFileSync(path.join(OUT, 'css', slug(f) + '.css'), 'utf8')).join('')
fs.writeFileSync(path.join(OUT, 'preload.css'), preloadCss)
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ generated: new Date().toISOString(), families: ok.sort() }, null, 1))

let bytes = 0
for (const f of fs.readdirSync(path.join(OUT, 'files'))) bytes += fs.statSync(path.join(OUT, 'files', f)).size
console.log(`\nDone: ${ok.length} families, ${fs.readdirSync(path.join(OUT, 'files')).length} files, ${(bytes / 1048576).toFixed(1)} MB`)
if (failed.length) { console.log(`\nSkipped ${failed.length} (they fall back to the server relay):`); failed.forEach((x) => console.log('  - ' + x)) }

const missingPreload = preload.filter((f) => !ok.includes(f))
if (missingPreload.length) {
  console.log('\nNOT switching to self-hosting: these first-paint fonts failed:', missingPreload.join(', '))
  console.log('Run the script again (it resumes).')
  process.exit(2)
}
const hp = path.join(ROOT, 'src/lib/fonts/hosting.ts')
fs.writeFileSync(hp, fs.readFileSync(hp, 'utf8').replace('SELF_HOSTED = false', 'SELF_HOSTED = true'))
console.log('\nSwitched SELF_HOSTED = true in src/lib/fonts/hosting.ts. Now upload public/fonts + src to GitHub.')
