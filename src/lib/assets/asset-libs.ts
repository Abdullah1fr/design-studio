// Asset libraries — static, file-based illustration packs served from
// /public/asset-libs/<id>/. Unlike the 48 inline illustrations in
// illustrations.ts these are NOT bundled into the JS: the editor loads a tiny
// index.json first, then a library's manifest.json only when its tab opens,
// and every SVG is fetched on demand. Adding a library never touches code:
// drop a folder with a manifest.json under public/asset-libs/ and run
// `node scripts/build-asset-index.mjs` (see docs/ASSET-LIBRARIES.md).

export const ASSET_LIBS_BASE = '/asset-libs'

export interface AssetCategory {
  id: string
  label: string
}

export interface AssetItem {
  id: string
  name: string
  category: string
  tags: string[]
  /** path relative to the library folder, e.g. "svg/characters/doggie.svg" */
  file: string
  /** natural size from the SVG viewBox */
  w: number
  h: number
  bytes: number
}

/** what index.json carries per library (no items — those live in the manifest) */
export interface AssetLibSummary {
  id: string
  name: string
  author?: string
  source?: string
  license: string
  licenseUrl?: string
  /** 'none-required' (CC0, MIT…) or 'required' (CC BY, CC BY-SA…) */
  attribution: 'none-required' | 'required'
  attributionText?: string
  kind: string
  count: number
  categories: AssetCategory[]
  /** manifest path relative to ASSET_LIBS_BASE */
  manifest: string
}

export interface AssetLibManifest extends Omit<AssetLibSummary, 'manifest'> {
  items: AssetItem[]
}

export interface AssetLibIndex {
  version: number
  libraries: AssetLibSummary[]
}

export const assetFileUrl = (libId: string, file: string) => `${ASSET_LIBS_BASE}/${libId}/${file}`

/** case-insensitive name/tag/category match; pure, so it is unit-tested */
export function filterAssets(items: AssetItem[], opts: { query?: string; category?: string }): AssetItem[] {
  const q = (opts.query ?? '').trim().toLowerCase()
  const cat = opts.category && opts.category !== 'all' ? opts.category : null
  return items.filter(
    (i) =>
      (!cat || i.category === cat) &&
      (!q || i.name.toLowerCase().includes(q) || i.tags.some((t) => t.includes(q)))
  )
}

/** scale (w,h) so the longer side equals `long`, keeping the aspect ratio */
export function fitSize(w: number, h: number, long: number): { width: number; height: number } {
  if (!(w > 0) || !(h > 0)) return { width: long, height: long }
  const k = long / Math.max(w, h)
  return { width: Math.round(w * k), height: Math.round(h * k) }
}

// ── lazy, cached fetchers (a failed fetch is not cached, so it can be retried)
const cache = new Map<string, Promise<unknown>>()

function cachedJson<T>(url: string): Promise<T> {
  let p = cache.get(url) as Promise<T> | undefined
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`)
      return r.json() as Promise<T>
    })
    p.catch(() => cache.delete(url))
    cache.set(url, p)
  }
  return p
}

export const fetchAssetIndex = () => cachedJson<AssetLibIndex>(`${ASSET_LIBS_BASE}/index.json`)

export const fetchAssetManifest = (lib: Pick<AssetLibSummary, 'manifest'>) =>
  cachedJson<AssetLibManifest>(`${ASSET_LIBS_BASE}/${lib.manifest}`)

export async function fetchAssetSvg(libId: string, file: string): Promise<string> {
  const r = await fetch(assetFileUrl(libId, file))
  if (!r.ok) throw new Error(`HTTP ${r.status} loading ${file}`)
  return r.text()
}
