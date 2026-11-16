'use client'

// ─────────────────────────────────────────────────────────────
// LibrarySoundsSection — the full sound catalogue (private GitHub
// repo ds-lib-sounds behind /api/library/sounds/*). Search and
// category chips run in the browser on the catalogue; a file only
// downloads when you press play or add. Rows load 40 at a time.
// ─────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from 'react'
import { Loader2, Plus, Search, X } from 'lucide-react'
import { filterLibrary, type LibraryEntry } from '@/lib/library/client'
import type { LibraryPlayer } from '@/hooks/use-library-player'
import { PlayButton, formatSeconds } from './library-ui'
import { cn } from '@/lib/utils'

const PAGE = 40

export function LibrarySoundsSection({
  items,
  player,
  adding,
  onAdd,
}: {
  items: LibraryEntry[]
  player: LibraryPlayer
  adding: string | null
  onAdd: (e: LibraryEntry) => void
}) {
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState('all')
  const [shown, setShown] = useState(PAGE)

  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const it of items) counts.set(it.category, (counts.get(it.category) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [items])

  const filtered = useMemo(() => filterLibrary(items, query, cat), [items, query, cat])
  useEffect(() => setShown(PAGE), [query, cat])

  const chips: Array<[string, number]> = [['all', items.length], ...categories]

  return (
    <section aria-label="Sound catalogue">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-white/50">All sounds</h4>
        <span className="text-[10px] text-white/40">{items.length} in the catalogue</span>
      </div>

      <div className="mt-2 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 focus-within:border-[#7630D7]/60">
        <Search size={14} className="shrink-0 text-white/40" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search all sounds — click, whoosh, impact…"
          className="min-w-0 flex-1 bg-transparent text-[13px] text-white/85 outline-none placeholder:text-white/35"
          aria-label="Search the sound catalogue"
          data-testid="library-search-input"
        />
        {query && (
          <button onClick={() => setQuery('')} aria-label="Clear search" className="text-white/40 hover:text-white/80">
            <X size={14} />
          </button>
        )}
      </div>

      <div className="-mx-3 mt-2 flex gap-1 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Categories">
        {chips.map(([c, n]) => (
          <button
            key={c}
            role="tab"
            aria-selected={cat === c}
            onClick={() => setCat(c)}
            className={cn(
              'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium capitalize transition-colors',
              cat === c ? 'bg-[#7630D7] text-white' : 'bg-white/5 text-white/60 hover:bg-white/10',
            )}
          >
            {c === 'all' ? 'All' : c} <span className="opacity-60">{n}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="mt-3 text-[11px] text-white/40">No sounds matched — try a broader term.</p>
      ) : (
        <div className="mt-2 space-y-1" data-testid="library-results">
          {filtered.slice(0, shown).map((it) => (
            <div
              key={it.id}
              className={cn(
                'group flex items-center gap-2 rounded-xl border px-2 py-1.5 transition-colors hover:border-[#7630D7]/60',
                player.playing === it.id ? 'border-[#7630D7]/70 bg-[#7630D7]/10' : 'border-transparent bg-white/[0.03]',
              )}
            >
              <PlayButton entry={it} player={player} className="h-7 w-7" />
              <button
                onClick={() => onAdd(it)}
                disabled={adding === it.id}
                title="Add to the page"
                className="flex min-w-0 flex-1 flex-col items-start text-left disabled:opacity-50"
              >
                <span className="w-full truncate text-[12px] font-medium text-white/85">{it.name}</span>
                <span className="w-full truncate text-[10px] capitalize text-white/40">
                  {it.category} · {formatSeconds(it.seconds)}
                </span>
              </button>
              {it.license === 'unverified' && (
                <span
                  className="shrink-0 rounded bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-medium text-amber-300/80"
                  title="Licence not verified — check before publishing"
                >
                  unverified
                </span>
              )}
              {adding === it.id ? (
                <Loader2 size={13} className="shrink-0 animate-spin text-white/50" />
              ) : (
                <Plus size={13} className="shrink-0 text-white/25 transition-colors group-hover:text-white/70" />
              )}
            </div>
          ))}
          {filtered.length > shown && (
            <button
              onClick={() => setShown((n) => n + PAGE)}
              className="mt-1 w-full rounded-xl border border-white/10 bg-white/[0.03] py-2 text-[12px] font-medium text-white/70 hover:border-[#7630D7]/60"
            >
              Show more ({filtered.length - shown} left)
            </button>
          )}
        </div>
      )}
    </section>
  )
}
