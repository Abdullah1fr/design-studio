'use client'

import { useEffect, useMemo, useState } from 'react'
import { Library, Search } from 'lucide-react'
import {
  assetFileUrl,
  fetchAssetIndex,
  fetchAssetManifest,
  fetchAssetSvg,
  filterAssets,
  type AssetItem,
  type AssetLibManifest,
  type AssetLibSummary,
} from '@/lib/assets/asset-libs'
import { addAssetSvg } from '../add-element'
import { AppHeader, type AppPanelProps } from './registry'
import { cn } from '@/lib/utils'

/**
 * Asset libraries (file-based packs under /public/asset-libs). The editor loads
 * index.json first, a library's manifest when its tab is selected, and each SVG
 * only when it scrolls into view (thumbnails) or is clicked (insert). The first
 * library is Open Doodles (CC0, Pablo Stanley). New libraries appear here
 * automatically once they are listed in index.json.
 */
export function AssetLibrariesApp({ onClose }: AppPanelProps) {
  const [libs, setLibs] = useState<AssetLibSummary[] | null>(null)
  const [libId, setLibId] = useState<string | null>(null)
  const [manifest, setManifest] = useState<AssetLibManifest | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [busy, setBusy] = useState<string | null>(null)

  // 1) the tiny index
  useEffect(() => {
    let alive = true
    fetchAssetIndex()
      .then((idx) => {
        if (!alive) return
        setLibs(idx.libraries)
        setLibId((cur) => cur ?? idx.libraries[0]?.id ?? null)
      })
      .catch((e) => alive && setError(String(e?.message ?? e)))
    return () => {
      alive = false
    }
  }, [])

  // 2) the selected library's manifest
  useEffect(() => {
    const lib = libs?.find((l) => l.id === libId)
    if (!lib) return
    let alive = true
    setManifest(null)
    setCategory('all')
    setError(null)
    fetchAssetManifest(lib)
      .then((m) => alive && setManifest(m))
      .catch((e) => alive && setError(String(e?.message ?? e)))
    return () => {
      alive = false
    }
  }, [libs, libId])

  const list = useMemo(
    () => (manifest ? filterAssets(manifest.items, { query, category }) : []),
    [manifest, query, category]
  )

  async function insert(item: AssetItem) {
    if (!manifest || busy) return
    setBusy(item.id)
    try {
      const svg = await fetchAssetSvg(manifest.id, item.file)
      addAssetSvg(svg, item.w, item.h)
    } catch (e) {
      setError(`Could not add “${item.name}”: ${String((e as Error)?.message ?? e)}`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <AppHeader icon={Library} title="Illustration libraries" onClose={onClose} />

      {libs && libs.length > 1 && (
        <div className="cv-tabscroll flex gap-1.5 overflow-x-auto pb-2 mb-1">
          {libs.map((l) => (
            <button
              key={l.id}
              onClick={() => setLibId(l.id)}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium border transition-colors',
                libId === l.id ? 'bg-[#34C77B] text-black border-transparent' : 'border-white/12 text-white/60 hover:border-white/30 hover:text-white'
              )}
            >
              {l.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 h-9 rounded-lg bg-white/[0.06] border border-white/10 px-2.5 mb-3">
        <Search size={12} className="text-white/40 shrink-0" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="bg-transparent outline-none text-[12px] text-white w-full placeholder:text-white/35"
          placeholder="Search this library"
          aria-label="Search this library"
        />
      </div>

      {manifest && (
        <div className="cv-tabscroll flex gap-1.5 overflow-x-auto pb-2 mb-1">
          {[{ id: 'all', label: 'All' }, ...manifest.categories].map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium border transition-colors',
                category === c.id ? 'bg-[#7630D7] text-white border-transparent' : 'border-white/12 text-white/60 hover:border-white/30 hover:text-white'
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {error && <p role="alert" className="text-[11px] text-red-300/90 mb-2">{error}</p>}
      {!manifest && !error && <p className="text-center text-[12px] text-white/40 py-6">Loading…</p>}

      <div className="grid grid-cols-2 gap-2">
        {list.map((i) => (
          <button
            key={i.id}
            onClick={() => insert(i)}
            disabled={busy === i.id}
            className={cn(
              'flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5',
              'hover:border-[#7630D7] hover:bg-[#7630D7]/10 transition-all disabled:opacity-60'
            )}
            aria-label={`Add ${i.name}`}
            title={`${i.name} · ${i.category}`}
          >
            <div className="w-full aspect-square rounded-lg bg-white flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={assetFileUrl(manifest!.id, i.file)}
                alt=""
                loading="lazy"
                decoding="async"
                width={i.w}
                height={i.h}
                className="max-w-full max-h-full object-contain"
              />
            </div>
            <span className="text-[10px] text-white/55 truncate w-full text-center">{i.name}</span>
          </button>
        ))}
      </div>
      {manifest && !list.length && (
        <p className="text-center text-[12px] text-white/40 py-6">Nothing matches “{query}”</p>
      )}

      {manifest && (
        <p className="mt-3 text-[10px] text-white/30 text-center leading-relaxed">
          {manifest.count} pieces · {manifest.name}
          {manifest.author ? ` by ${manifest.author}` : ''} ·{' '}
          {manifest.licenseUrl ? (
            <a href={manifest.licenseUrl} target="_blank" rel="noreferrer noopener" className="underline hover:text-white/60">
              {manifest.license}
            </a>
          ) : (
            manifest.license
          )}
          {manifest.attribution === 'required' && manifest.attributionText ? ` · ${manifest.attributionText}` : ''}
        </p>
      )}
    </div>
  )
}
