'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, ChevronDown, Check, Upload, Trash2, Star, X } from 'lucide-react'
import { FONTS } from '@/lib/editor-utils'
import type { FontOption } from '@/lib/fonts/catalog'
import { ensureFontLoaded, ensureFontsLoaded, loadCustomFonts, type CustomFont } from '@/lib/fonts/loader'
import { toast } from '@/hooks/use-toast'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { cn } from '@/lib/utils'

const PAGE = 40
const RECENT_KEY = 'ds-recent-fonts'
const FAV_KEY = 'ds-fav-fonts'
const ARABIC_SAMPLE = 'أبجد هوز حطي كلمن'
const SHEET_BREAKPOINT = 640

type Entry = {
  family: string
  label: string
  weights: string
  category: FontOption['category'] | 'custom'
  script?: 'arabic'
}
type ScriptFilter = 'all' | 'latin' | 'arabic'
type CatFilter = 'all' | 'fav' | 'custom' | FontOption['category']

const CATEGORY_LABEL: Record<Entry['category'], string> = {
  sans: 'Sans',
  serif: 'Serif',
  display: 'Display',
  handwriting: 'Handwriting',
  mono: 'Mono',
  custom: 'Uploaded',
}

function readList(key: string, max: number): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : []
  } catch {
    return []
  }
}
function writeList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    /* storage unavailable — recents/favorites are a convenience */
  }
}

/** the catalog labels Arabic families "Cairo (Arabic)" — the badge says it already */
const displayName = (f: Entry) => f.label.replace(/\s*\(Arabic\)$/, '')

interface FontDropdownProps {
  value: string
  onChange: (family: string) => void
}

/** Font picker: search, script switch (All / Latin / عربي), category chips with
 *  counts, favorites, recently used, uploaded fonts, keyboard navigation, and a
 *  bottom sheet on phones. Each row previews the font in its own face. */
export function FontDropdown({ value, onChange }: FontDropdownProps) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [sheet, setSheet] = useState(false)
  const [query, setQuery] = useState('')
  const [script, setScript] = useState<ScriptFilter>('all')
  const [cat, setCat] = useState<CatFilter>('all')
  const [custom, setCustom] = useState<CustomFont[]>([])
  const [shown, setShown] = useState(PAGE)
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState<string[]>([])
  const [favs, setFavs] = useState<string[]>([])
  const ref = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // the selected family must render in its own typeface
  useEffect(() => {
    ensureFontLoaded(value)
  }, [value])

  const customEntries = useMemo<Entry[]>(
    () => custom.map((f) => ({ family: f.family, label: f.family, weights: '400,700', category: 'custom' as const })),
    [custom],
  )
  const allFonts = useMemo<Entry[]>(() => [...customEntries, ...(FONTS as Entry[])], [customEntries])
  const favSet = useMemo(() => new Set(favs), [favs])

  const q = query.trim().toLowerCase()
  const wantsArabic = q === 'arabic' || q === 'عربي' || q === 'عربى'

  const scriptOk = (f: Entry) => script === 'all' || (script === 'arabic' ? f.script === 'arabic' : f.script !== 'arabic')
  const queryOk = (f: Entry) =>
    !q ||
    (wantsArabic
      ? f.script === 'arabic'
      : f.label.toLowerCase().includes(q) || f.family.toLowerCase().includes(q) || CATEGORY_LABEL[f.category].toLowerCase().includes(q))

  // chip counts follow the script switch + search, so a chip never promises rows that aren't there
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0, fav: 0, custom: 0, sans: 0, serif: 0, display: 0, handwriting: 0, mono: 0 }
    for (const f of allFonts) {
      if (!scriptOk(f) || !queryOk(f)) continue
      c.all++
      c[f.category]++
      if (favSet.has(f.family)) c.fav++
    }
    return c
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allFonts, script, q, favSet])

  const chips = useMemo(() => {
    const out: Array<{ id: CatFilter; label: string }> = [{ id: 'all', label: 'All' }]
    if (favs.length) out.push({ id: 'fav', label: 'Favorites' })
    if (custom.length) out.push({ id: 'custom', label: 'Uploaded' })
    out.push(
      { id: 'sans', label: 'Sans' },
      { id: 'serif', label: 'Serif' },
      { id: 'display', label: 'Display' },
      { id: 'handwriting', label: 'Handwriting' },
      { id: 'mono', label: 'Mono' },
    )
    return out
  }, [favs.length, custom.length])

  const list = useMemo(
    () =>
      allFonts.filter(
        (f) =>
          scriptOk(f) &&
          queryOk(f) &&
          (cat === 'all' || (cat === 'fav' ? favSet.has(f.family) : f.category === cat)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allFonts, script, q, cat, favSet],
  )

  const browsing = cat === 'all' && !q
  const byFamily = useMemo(() => new Map(allFonts.map((f) => [f.family, f])), [allFonts])
  const pick = (names: string[]) =>
    names.map((n) => byFamily.get(n)).filter((f): f is Entry => !!f && scriptOk(f))
  const favEntries = useMemo(
    () => (browsing ? pick(favs) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [browsing, favs, byFamily, script],
  )
  const recentEntries = useMemo(
    () => (browsing ? pick(recent) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [browsing, recent, byFamily, script],
  )

  const sections = useMemo(() => {
    const out: Array<{ id: string; title: string; items: Entry[] }> = []
    if (favEntries.length) out.push({ id: 'fav', title: 'Favorites', items: favEntries })
    if (recentEntries.length) out.push({ id: 'recent', title: 'Recently used', items: recentEntries })
    out.push({
      id: 'all',
      title: browsing ? `All fonts · ${list.length}` : `${list.length} ${list.length === 1 ? 'result' : 'results'}`,
      items: list.slice(0, shown),
    })
    return out
  }, [favEntries, recentEntries, list, shown, browsing])

  const navList = useMemo(() => sections.flatMap((s) => s.items), [sections])

  // load the stylesheets of the rows that are on screen — ONE batched request
  useEffect(() => {
    if (!open) return
    void ensureFontsLoaded(navList.map((f) => f.family))
  }, [open, navList])

  useEffect(() => {
    setShown(PAGE)
    setActive(0)
    listRef.current?.scrollTo({ top: 0 })
  }, [query, cat, script])

  // keep the keyboard-highlighted row in view
  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector<HTMLElement>(`[data-nav="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const refreshCustom = async () => setCustom(await loadCustomFonts())

  const close = () => {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  const toggle = () => {
    if (open) return close()
    const isSheet = window.innerWidth < SHEET_BREAKPOINT
    setSheet(isSheet)
    const r = ref.current?.getBoundingClientRect()
    if (r && !isSheet) {
      const W = 320
      const H = 440
      const x = Math.max(8, Math.min(r.left, window.innerWidth - W - 12))
      const y = r.bottom + 6 + H > window.innerHeight ? Math.max(8, r.top - H - 6) : r.bottom + 6
      setPos({ x, y })
    } else {
      setPos({ x: 0, y: 0 })
    }
    setQuery('')
    setCat('all')
    setScript('all')
    setRecent(readList(RECENT_KEY, 6))
    setFavs(readList(FAV_KEY, 60))
    void refreshCustom()
    ensureFontLoaded(value)
    setOpen(true)
  }

  const choose = (family: string) => {
    onChange(family)
    ensureFontLoaded(family)
    writeList(RECENT_KEY, [family, ...readList(RECENT_KEY, 6).filter((f) => f !== family)].slice(0, 6))
    close()
  }

  const toggleFav = (family: string) => {
    setFavs((cur) => {
      const next = cur.includes(family) ? cur.filter((f) => f !== family) : [family, ...cur].slice(0, 60)
      writeList(FAV_KEY, next)
      return next
    })
  }

  const move = (to: number) => {
    const i = Math.max(0, Math.min(navList.length - 1, to))
    setActive(i)
    if (i >= navList.length - 8 && shown < list.length) setShown((n) => n + PAGE)
  }

  const onSearchKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      move(active + 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      move(active - 1)
    } else if (e.key === 'PageDown') {
      e.preventDefault()
      move(active + 6)
    } else if (e.key === 'PageUp') {
      e.preventDefault()
      move(active - 6)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const f = navList[active]
      if (f) choose(f.family)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      close()
    }
    // the canvas shortcuts (Delete, arrows, …) must not fire while typing a search
    e.stopPropagation()
  }

  const upload = async (file: File) => {
    const ext = (file.name.split('.').pop() ?? '').toLowerCase()
    const family = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Custom font'
    try {
      const res = await fetch(`/api/fonts/custom?family=${encodeURIComponent(family)}&ext=${encodeURIComponent(ext)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: await file.arrayBuffer(),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? 'Upload failed')
      }
      const font = (await res.json()) as CustomFont
      setCustom((c) => [font, ...c.filter((f) => f.id !== font.id)])
      onChange(font.family)
      close()
    } catch (err) {
      console.error('font upload failed', err)
      toast({ title: 'Font upload failed', description: err instanceof Error ? err.message : undefined, variant: 'destructive' })
    }
  }

  const removeCustom = async (id: string) => {
    const res = await fetch(`/api/fonts/custom?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (res.ok) setCustom((c) => c.filter((f) => f.id !== id))
  }

  const scriptTabs: Array<{ id: ScriptFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'latin', label: 'Latin' },
    { id: 'arabic', label: 'عربي' },
  ]

  let rowIndex = -1

  return (
    <div ref={ref} className="relative shrink-0">
      <input
        ref={fileRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void upload(f)
          e.target.value = ''
        }}
        aria-label="Upload font file"
      />
      <button
        ref={triggerRef}
        onClick={toggle}
        className="cv-tbtn gap-1.5 !min-w-[112px] !max-w-[148px] !px-2.5"
        aria-label="Toggle font selector"
        aria-haspopup="listbox"
        aria-expanded={open}
        title={`Font: ${value}`}
      >
        <span className="truncate text-[13px]" style={{ fontFamily: `"${value}", Inter, sans-serif` }}>{value}</span>
        <ChevronDown size={12} className="opacity-60 shrink-0" />
      </button>

      {open && pos && (sheet ? (
        <BottomSheet open onClose={close} title="Fonts" backdrop="clear" height="half" expandable scroll={false} zIndex={80}>
          <div className="flex h-full min-h-0 flex-col">
        {/* header: search + script switch + category chips */}
        <div className="p-3 pb-2 border-b border-white/[0.07] shrink-0 space-y-2">
          <div className="flex items-center gap-2 h-10 rounded-xl bg-white/[0.06] border border-white/10 px-3 focus-within:border-[#7630D7]/70 focus-within:bg-white/[0.08]">
            <Search size={14} className="text-white/40 shrink-0" />
            <input
              autoFocus={!sheet}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKey}
              className="bg-transparent outline-none text-[13px] text-white w-full placeholder:text-white/35"
              placeholder={`Search ${allFonts.length} fonts…`}
              aria-label="Search fonts"
              aria-controls="ds-font-list"
              aria-activedescendant={navList.length ? `ds-font-opt-${active}` : undefined}
              autoComplete="off"
              spellCheck={false}
            />
            {query && (
              <button onClick={() => setQuery('')} aria-label="Clear search" className="text-white/40 hover:text-white/80 shrink-0">
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-white/[0.05] p-0.5" role="tablist" aria-label="Script">
            {scriptTabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={script === t.id}
                onClick={() => setScript(t.id)}
                className={cn(
                  'flex-1 h-7 rounded-md text-[12px] font-medium transition-colors',
                  script === t.id ? 'bg-white/[0.16] text-white shadow-sm' : 'text-white/55 hover:text-white',
                )}
                style={t.id === 'arabic' ? { fontFamily: 'Cairo, Inter, sans-serif' } : undefined}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="-mx-3 px-3 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="tablist" aria-label="Font categories">
            {chips.map((c) => {
              const n = counts[c.id] ?? 0
              const disabled = n === 0 && c.id !== 'all' && cat !== c.id
              return (
                <button
                  key={c.id}
                  role="tab"
                  aria-selected={cat === c.id}
                  disabled={disabled}
                  onClick={() => setCat(c.id)}
                  className={cn(
                    'shrink-0 h-7 px-2.5 rounded-full text-[11px] font-medium border transition-colors inline-flex items-center gap-1',
                    cat === c.id
                      ? 'bg-[#7630D7] border-[#7630D7] text-white'
                      : 'bg-transparent text-white/65 border-white/12 hover:text-white hover:border-white/25',
                    disabled && 'opacity-35 pointer-events-none',
                  )}
                >
                  {c.id === 'fav' && <Star size={10} className="fill-current" />}
                  {c.label}
                  <span className="opacity-60 tabular-nums">{n}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* font rows */}
        <div
          ref={listRef}
          id="ds-font-list"
          role="listbox"
          aria-label="Fonts"
          className="flex-1 min-h-0 overflow-y-auto cv-scroll pb-1"
          onScroll={(e) => {
            const el = e.currentTarget
            if (el.scrollHeight - el.scrollTop - el.clientHeight < 200 && shown < list.length) setShown((n) => n + PAGE)
          }}
        >
          {sections.map((sec) => (
            <div key={sec.id}>
              <div className="sticky top-0 z-[1] px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-white/40 bg-[var(--cv-menu,#121319)]">
                {sec.title}
              </div>
              {sec.items.map((f) => {
                rowIndex++
                const i = rowIndex
                const isCustom = f.category === 'custom'
                const customFont = isCustom ? custom.find((c) => c.family === f.family) : null
                const arabic = f.script === 'arabic'
                const selected = value === f.family
                const fav = favSet.has(f.family)
                const nWeights = f.weights.split(',').length
                return (
                  <div
                    key={`${sec.id}-${f.family}`}
                    id={`ds-font-opt-${i}`}
                    data-nav={i}
                    role="option"
                    aria-selected={selected}
                    onMouseMove={() => active !== i && setActive(i)}
                    className={cn(
                      'group relative flex items-center gap-1 pl-2 pr-1.5 mx-1.5 h-[54px] rounded-lg cursor-pointer',
                      selected && 'bg-[#7630D7]/15',
                      active === i && 'bg-white/[0.09]',
                    )}
                  >
                    <button
                      onClick={() => choose(f.family)}
                      className="flex items-center gap-2.5 flex-1 min-w-0 h-full text-left"
                      tabIndex={-1}
                    >
                      <Check size={13} className={cn('shrink-0', selected ? 'text-[#7BE8E1]' : 'text-transparent')} />
                      <span className="flex-1 min-w-0 flex flex-col justify-center">
                        <span
                          className="block truncate text-[19px] leading-[1.25] text-white"
                          style={{ fontFamily: `"${f.family}", Inter, sans-serif` }}
                          dir={arabic ? 'rtl' : 'ltr'}
                          lang={arabic ? 'ar' : undefined}
                        >
                          <bdi style={{ textAlign: 'left' }}>{arabic ? ARABIC_SAMPLE : displayName(f)}</bdi>
                        </span>
                        <span className="flex items-center gap-1.5 text-[10px] text-white/40 leading-tight mt-0.5">
                          <span className="truncate">{arabic ? displayName(f) : CATEGORY_LABEL[f.category]}</span>
                          <span aria-hidden>·</span>
                          <span className="shrink-0">{nWeights} {nWeights === 1 ? 'weight' : 'weights'}</span>
                          {arabic && <span className="shrink-0 rounded bg-[#7BE8E1]/12 px-1 text-[#7BE8E1]/90" style={{ fontFamily: 'Cairo, Inter, sans-serif' }}>عربي</span>}
                        </span>
                      </span>
                    </button>
                    {customFont && (
                      <button
                        onClick={() => void removeCustom(customFont.id)}
                        className="h-8 w-8 grid place-items-center rounded-md text-white/40 hover:text-red-400 hover:bg-white/10 shrink-0"
                        aria-label={`Delete font ${f.label}`}
                        title="Delete uploaded font"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                    <button
                      onClick={() => toggleFav(f.family)}
                      tabIndex={-1}
                      aria-label={fav ? `Remove ${f.label} from favorites` : `Add ${f.label} to favorites`}
                      aria-pressed={fav}
                      title={fav ? 'Remove from favorites' : 'Add to favorites'}
                      className={cn(
                        'h-8 w-8 grid place-items-center rounded-md shrink-0 hover:bg-white/10 transition-opacity',
                        fav ? 'text-amber-300 opacity-100' : 'text-white/35 hover:text-white/80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100',
                      )}
                    >
                      <Star size={14} className={fav ? 'fill-current' : ''} />
                    </button>
                  </div>
                )
              })}
            </div>
          ))}
          {!navList.length && (
            <div className="px-4 py-10 text-center text-[12px] text-white/45">
              {cat === 'fav' ? 'Star a font to keep it here.' : query ? <>No fonts match “{query}”.</> : 'No fonts here yet.'}
            </div>
          )}
          {shown < list.length && (
            <button onClick={() => setShown((n) => n + PAGE)} className="w-full py-2.5 text-[11px] text-white/50 hover:text-white">
              Show more ({list.length - shown} left)
            </button>
          )}
        </div>

        {/* upload */}
        <button
          onClick={() => fileRef.current?.click()}
          className="shrink-0 w-full flex items-center justify-center gap-1.5 h-11 border-t border-white/[0.07] text-[12px] text-white/65 hover:text-white hover:bg-white/[0.05] transition-colors"
          aria-label="Upload a custom font"
        >
          <Upload size={13} /> Upload your own font (.ttf .otf .woff .woff2)
        </button>

          </div>
        </BottomSheet>
      ) : (
        <>
          <div
            className="fixed inset-0 z-[60]"
            onClick={close}
            onContextMenu={(e) => { e.preventDefault(); close() }}
          />
          <div
            className="cv-menu !p-0 flex flex-col overflow-hidden !min-w-[320px] !max-w-[320px] !rounded-xl h-[440px]"
            style={{ left: pos.x, top: pos.y }}
            role="dialog"
            aria-label="Choose a font"
          >
            {/* header: search + script switch + category chips */}
            <div className="p-3 pb-2 border-b border-white/[0.07] shrink-0 space-y-2">
              <div className="flex items-center gap-2 h-10 rounded-xl bg-white/[0.06] border border-white/10 px-3 focus-within:border-[#7630D7]/70 focus-within:bg-white/[0.08]">
                <Search size={14} className="text-white/40 shrink-0" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onSearchKey}
                  className="bg-transparent outline-none text-[13px] text-white w-full placeholder:text-white/35"
                  placeholder={`Search ${allFonts.length} fonts…`}
                  aria-label="Search fonts"
                  aria-controls="ds-font-list"
                  aria-activedescendant={navList.length ? `ds-font-opt-${active}` : undefined}
                  autoComplete="off"
                  spellCheck={false}
                />
                {query && (
                  <button onClick={() => setQuery('')} aria-label="Clear search" className="text-white/40 hover:text-white/80 shrink-0">
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-white/[0.05] p-0.5" role="tablist" aria-label="Script">
                {scriptTabs.map((t) => (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={script === t.id}
                    onClick={() => setScript(t.id)}
                    className={cn(
                      'flex-1 h-7 rounded-md text-[12px] font-medium transition-colors',
                      script === t.id ? 'bg-white/[0.16] text-white shadow-sm' : 'text-white/55 hover:text-white',
                    )}
                    style={t.id === 'arabic' ? { fontFamily: 'Cairo, Inter, sans-serif' } : undefined}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="-mx-3 px-3 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="tablist" aria-label="Font categories">
                {chips.map((c) => {
                  const n = counts[c.id] ?? 0
                  const disabled = n === 0 && c.id !== 'all' && cat !== c.id
                  return (
                    <button
                      key={c.id}
                      role="tab"
                      aria-selected={cat === c.id}
                      disabled={disabled}
                      onClick={() => setCat(c.id)}
                      className={cn(
                        'shrink-0 h-7 px-2.5 rounded-full text-[11px] font-medium border transition-colors inline-flex items-center gap-1',
                        cat === c.id
                          ? 'bg-[#7630D7] border-[#7630D7] text-white'
                          : 'bg-transparent text-white/65 border-white/12 hover:text-white hover:border-white/25',
                        disabled && 'opacity-35 pointer-events-none',
                      )}
                    >
                      {c.id === 'fav' && <Star size={10} className="fill-current" />}
                      {c.label}
                      <span className="opacity-60 tabular-nums">{n}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* font rows */}
            <div
              ref={listRef}
              id="ds-font-list"
              role="listbox"
              aria-label="Fonts"
              className="flex-1 min-h-0 overflow-y-auto cv-scroll pb-1"
              onScroll={(e) => {
                const el = e.currentTarget
                if (el.scrollHeight - el.scrollTop - el.clientHeight < 200 && shown < list.length) setShown((n) => n + PAGE)
              }}
            >
              {sections.map((sec) => (
                <div key={sec.id}>
                  <div className="sticky top-0 z-[1] px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-white/40 bg-[var(--cv-menu,#121319)]">
                    {sec.title}
                  </div>
                  {sec.items.map((f) => {
                    rowIndex++
                    const i = rowIndex
                    const isCustom = f.category === 'custom'
                    const customFont = isCustom ? custom.find((c) => c.family === f.family) : null
                    const arabic = f.script === 'arabic'
                    const selected = value === f.family
                    const fav = favSet.has(f.family)
                    const nWeights = f.weights.split(',').length
                    return (
                      <div
                        key={`${sec.id}-${f.family}`}
                        id={`ds-font-opt-${i}`}
                        data-nav={i}
                        role="option"
                        aria-selected={selected}
                        onMouseMove={() => active !== i && setActive(i)}
                        className={cn(
                          'group relative flex items-center gap-1 pl-2 pr-1.5 mx-1.5 h-[54px] rounded-lg cursor-pointer',
                          selected && 'bg-[#7630D7]/15',
                          active === i && 'bg-white/[0.09]',
                        )}
                      >
                        <button
                          onClick={() => choose(f.family)}
                          className="flex items-center gap-2.5 flex-1 min-w-0 h-full text-left"
                          tabIndex={-1}
                        >
                          <Check size={13} className={cn('shrink-0', selected ? 'text-[#7BE8E1]' : 'text-transparent')} />
                          <span className="flex-1 min-w-0 flex flex-col justify-center">
                            <span
                              className="block truncate text-[19px] leading-[1.25] text-white"
                              style={{ fontFamily: `"${f.family}", Inter, sans-serif` }}
                              dir={arabic ? 'rtl' : 'ltr'}
                              lang={arabic ? 'ar' : undefined}
                            >
                              <bdi style={{ textAlign: 'left' }}>{arabic ? ARABIC_SAMPLE : displayName(f)}</bdi>
                            </span>
                            <span className="flex items-center gap-1.5 text-[10px] text-white/40 leading-tight mt-0.5">
                              <span className="truncate">{arabic ? displayName(f) : CATEGORY_LABEL[f.category]}</span>
                              <span aria-hidden>·</span>
                              <span className="shrink-0">{nWeights} {nWeights === 1 ? 'weight' : 'weights'}</span>
                              {arabic && <span className="shrink-0 rounded bg-[#7BE8E1]/12 px-1 text-[#7BE8E1]/90" style={{ fontFamily: 'Cairo, Inter, sans-serif' }}>عربي</span>}
                            </span>
                          </span>
                        </button>
                        {customFont && (
                          <button
                            onClick={() => void removeCustom(customFont.id)}
                            className="h-8 w-8 grid place-items-center rounded-md text-white/40 hover:text-red-400 hover:bg-white/10 shrink-0"
                            aria-label={`Delete font ${f.label}`}
                            title="Delete uploaded font"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                        <button
                          onClick={() => toggleFav(f.family)}
                          tabIndex={-1}
                          aria-label={fav ? `Remove ${f.label} from favorites` : `Add ${f.label} to favorites`}
                          aria-pressed={fav}
                          title={fav ? 'Remove from favorites' : 'Add to favorites'}
                          className={cn(
                            'h-8 w-8 grid place-items-center rounded-md shrink-0 hover:bg-white/10 transition-opacity',
                            fav ? 'text-amber-300 opacity-100' : 'text-white/35 hover:text-white/80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100',
                          )}
                        >
                          <Star size={14} className={fav ? 'fill-current' : ''} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              ))}
              {!navList.length && (
                <div className="px-4 py-10 text-center text-[12px] text-white/45">
                  {cat === 'fav' ? 'Star a font to keep it here.' : query ? <>No fonts match “{query}”.</> : 'No fonts here yet.'}
                </div>
              )}
              {shown < list.length && (
                <button onClick={() => setShown((n) => n + PAGE)} className="w-full py-2.5 text-[11px] text-white/50 hover:text-white">
                  Show more ({list.length - shown} left)
                </button>
              )}
            </div>

            {/* upload */}
            <button
              onClick={() => fileRef.current?.click()}
              className="shrink-0 w-full flex items-center justify-center gap-1.5 h-11 border-t border-white/[0.07] text-[12px] text-white/65 hover:text-white hover:bg-white/[0.05] transition-colors"
              aria-label="Upload a custom font"
            >
              <Upload size={13} /> Upload your own font (.ttf .otf .woff .woff2)
            </button>

          </div>
        </>
      ))}
    </div>
  )
}
