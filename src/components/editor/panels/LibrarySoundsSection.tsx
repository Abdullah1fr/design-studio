'use client'

// ─────────────────────────────────────────────────────────────
// LibrarySoundsSection — the big sound catalogue (private GitHub
// repo ds-lib-sounds behind /api/library/sounds/*). Search + category
// chips run in the browser on the catalogue (a few hundred entries);
// a file only downloads when you press play or add. Sits in the Audio
// panel next to the built-in 16-sound pack, which stays untouched.
// ─────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState } from 'react'
import { Info, Loader2, Pause, Play, Plus, Search } from 'lucide-react'
import { addLibrarySound } from '../add-element'
import { filterLibrary, libraryFileUrl, loadLibraryManifest, type LibraryEntry } from '@/lib/library/client'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

const PAGE = 40

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; items: LibraryEntry[] }
  | { kind: 'error'; message: string; code: string }

export function LibrarySoundsSection() {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState('all')
  const [shown, setShown] = useState(PAGE)
  const [playing, setPlaying] = useState<string | null>(null)
  const [loadingPlay, setLoadingPlay] = useState<string | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    let alive = true
    loadLibraryManifest('sounds')
      .then((m) => alive && setState({ kind: 'ready', items: m.items }))
      .catch((err: unknown) => {
        if (!alive) return
        const e = err as { message?: string; code?: string }
        setState({ kind: 'error', message: e.message || 'Library unavailable.', code: e.code || 'ERROR' })
      })
    return () => {
      alive = false
      audioRef.current?.pause()
    }
  }, [])

  const items = state.kind === 'ready' ? state.items : []

  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const it of items) counts.set(it.category, (counts.get(it.category) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [items])

  const filtered = useMemo(() => filterLibrary(items, query, cat), [items, query, cat])

  useEffect(() => setShown(PAGE), [query, cat])

  const togglePlay = (it: LibraryEntry) => {
    const current = audioRef.current
    if (playing === it.id && current) {
      current.pause()
      setPlaying(null)
      return
    }
    current?.pause()
    const a = new Audio(libraryFileUrl('sounds', it.file))
    audioRef.current = a
    setPlaying(null)
    setLoadingPlay(it.id)
    a.addEventListener('playing', () => {
      setLoadingPlay(null)
      setPlaying(it.id)
    })
    a.addEventListener('ended', () => setPlaying((p) => (p === it.id ? null : p)))
    a.addEventListener('error', () => {
      setLoadingPlay(null)
      setPlaying(null)
      toast({ title: 'Could not play the sound', description: 'Check your connection and try again.' })
    })
    void a.play().catch(() => {
      setLoadingPlay(null)
      toast({ title: 'Could not play the sound' })
    })
  }

  const insert = async (it: LibraryEntry) => {
    if (adding) return
    setAdding(it.id)
    try {
      await addLibrarySound(it)
      toast({
        title: 'Sound added',
        description: it.license === 'unverified' ? 'Licence not verified for this one — check CREDITS before publishing.' : `${it.pack || 'Library'} — ${it.license}`,
      })
    } catch (err) {
      toast({ title: 'Could not add the sound', description: err instanceof Error ? err.message : 'Try again.' })
    } finally {
      setAdding(null)
    }
  }

  return (
    <section aria-label="Sound catalogue">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-white/50">Catalogue</h4>
        <span className="text-[10px] text-white/40">
          {state.kind === 'ready' ? `${items.length} sounds` : state.kind === 'loading' ? 'loading…' : ''}
        </span>
      </div>

      {state.kind === 'loading' && (
        <p className="mt-2 flex items-center gap-2 text-[11px] text-white/40">
          <Loader2 size={13} className="animate-spin" /> Loading the catalogue…
        </p>
      )}

      {state.kind === 'error' && (
        <div className="mt-2 rounded-xl border border-amber-400/25 bg-amber-400/10 p-2.5 text-[11px] leading-relaxed text-amber-200/90" data-testid="library-error">
          <span className="flex items-start gap-1.5">
            <Info size={13} className="mt-0.5 shrink-0" />
            <span>
              {state.code === 'NO_TOKEN'
                ? 'The sound catalogue is not connected on this server yet.'
                : state.message}
            </span>
          </span>
        </div>
      )}

      {state.kind === 'ready' && (
        <>
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <Search size={14} className="shrink-0 text-white/40" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the catalogue — click, whoosh, impact…"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-white/85 outline-none placeholder:text-white/35"
              aria-label="Search the sound catalogue"
              data-testid="library-search-input"
            />
          </div>

          <div className="mt-2 flex flex-wrap gap-1">
            {[['all', items.length] as const, ...categories].map(([c, n]) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                aria-pressed={cat === c}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-medium capitalize transition-colors',
                  cat === c ? 'bg-[#7630D7] text-white' : 'bg-white/5 text-white/60 hover:bg-white/10',
                )}
              >
                {c === 'all' ? 'All' : c} <span className="opacity-60">{n}</span>
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <p className="mt-2 text-[11px] text-white/40">No sounds matched — try a broader term.</p>
          ) : (
            <div className="mt-2 space-y-1.5" data-testid="library-results">
              {filtered.slice(0, shown).map((it) => (
                <div
                  key={it.id}
                  className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2 hover:border-[#7630D7]/60"
                >
                  <button
                    onClick={() => togglePlay(it)}
                    title={`Play ${it.name}`}
                    aria-label={`Play ${it.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/70 transition-colors hover:bg-[#7630D7]/40 hover:text-white"
                  >
                    {loadingPlay === it.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : playing === it.id ? (
                      <Pause size={14} />
                    ) : (
                      <Play size={14} />
                    )}
                  </button>
                  <button
                    onClick={() => void insert(it)}
                    disabled={adding === it.id}
                    title="Add to the page"
                    className="flex min-w-0 flex-1 flex-col items-start text-left disabled:opacity-50"
                  >
                    <span className="w-full truncate text-[12px] font-medium text-white/85">{it.name}</span>
                    <span className="w-full truncate text-[10px] text-white/40">
                      {it.seconds.toFixed(1)}s · {it.category}
                      {it.license === 'unverified' ? ' · licence unverified' : ` · ${it.license}`}
                    </span>
                  </button>
                  {adding === it.id ? (
                    <Loader2 size={13} className="shrink-0 animate-spin text-white/50" />
                  ) : (
                    <Plus size={14} className="shrink-0 text-white/30" />
                  )}
                </div>
              ))}
              {filtered.length > shown && (
                <button
                  onClick={() => setShown((n) => n + PAGE)}
                  className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-2 text-[12px] font-medium text-white/70 hover:border-[#7630D7]/60"
                >
                  Show more ({filtered.length - shown} left)
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
