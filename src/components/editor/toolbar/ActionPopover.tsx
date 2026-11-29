'use client'

import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Link2, MousePointerClick, Music, Play, Volume2, X } from 'lucide-react'
import { useEditorStore, currentPageData } from '@/store/editor-store'
import type { AnyElement, AudioElement, ElementAction } from '@/lib/types'
import { isRunnableAction, safeActionUrl } from '@/lib/interactions'
import { ToolbarPopover, SliderRow } from './popover-kit'

/**
 * Interactions popover — available on any single-selected element.
 * Pick what a viewer's click / tap does in Preview, Present and shared views:
 * play a sound (any audio element already on the page — it can be hidden
 * behind other layers) or open a link.
 */
export function ActionPopover({ el, ids }: { el: AnyElement; ids: string[] }) {
  const update = useEditorStore((s) => s.updateElements)
  const updateLive = useEditorStore((s) => s.updateElementsLive)
  // useShallow: .filter() returns a NEW array on every call, which makes a
  // plain selector look "changed" each render (React error #185 — infinite
  // update loop). useShallow compares the array's contents instead.
  const audios = useEditorStore(
    useShallow((s) => currentPageData(s).elements.filter((e): e is AudioElement => e.type === 'audio')),
  )
  const action = el.action
  const [tab, setTab] = useState<'none' | 'sound' | 'link'>(action?.kind ?? 'none')
  const [url, setUrl] = useState(action?.kind === 'link' ? action.url : '')
  const [urlError, setUrlError] = useState(false)
  const active = isRunnableAction(action)

  const set = (a: ElementAction | undefined) => update(ids, { action: a })

  const test = (src: string, volume = 1) => {
    try {
      const a = new Audio(src)
      a.volume = Math.min(1, Math.max(0, volume))
      void a.play().catch(() => {})
    } catch {
      /* unsupported — ignore */
    }
  }

  const applyUrl = () => {
    const safe = safeActionUrl(url)
    if (!safe) {
      setUrlError(true)
      return
    }
    setUrlError(false)
    setUrl(safe)
    set({ kind: 'link', url: safe })
  }

  const tabBtn = (id: 'none' | 'sound' | 'link', label: string) => (
    <button
      key={id}
      className="h-7 flex-1 rounded-md text-[11px] font-semibold border border-white/10 hover:bg-white/[0.07]"
      data-active={tab === id}
      style={tab === id ? { background: 'rgba(118,48,215,0.35)', borderColor: '#7630D7' } : undefined}
      onClick={() => {
        setTab(id)
        if (id === 'none') set(undefined)
      }}
    >
      {label}
    </button>
  )

  return (
    <ToolbarPopover
      width={272}
      trigger={(open) => (
        <button
          className="cv-tbtn gap-1 !px-2.5"
          data-active={open || active}
          aria-label="Click action"
          title="Click action — play a sound or open a link when someone clicks this (Preview / Present)"
        >
          <MousePointerClick size={14} /> <span className="text-[12px] hidden lg:inline">Action</span>
        </button>
      )}
    >
      <div className="text-[12px] font-bold text-white/90 mb-2">When clicked</div>
      <div className="flex gap-1.5 mb-3">
        {tabBtn('none', 'Nothing')}
        {tabBtn('sound', 'Play sound')}
        {tabBtn('link', 'Open link')}
      </div>

      {tab === 'sound' && (
        <div>
          {audios.length === 0 ? (
            <p className="text-[11px] text-white/55 leading-relaxed">
              Add a sound first (Audio tab on the left), then come back and pick it here. You can hide its card
              behind another element — it will still play.
            </p>
          ) : (
            <div className="flex flex-col gap-1 max-h-[150px] overflow-y-auto cv-scroll-dark">
              {audios.map((a) => {
                const selected = action?.kind === 'sound' && action.src === a.src
                return (
                  <div key={a.id} className="flex items-center gap-1">
                    <button
                      className="flex-1 min-w-0 flex items-center gap-1.5 h-8 px-2 rounded-lg border text-left text-[11px] text-white/90 hover:bg-white/[0.07]"
                      style={{ borderColor: selected ? '#7630D7' : 'rgba(255,255,255,0.1)', background: selected ? 'rgba(118,48,215,0.25)' : undefined }}
                      onClick={() => set({ kind: 'sound', src: a.src, name: a.name, volume: action?.kind === 'sound' ? action.volume : 1 })}
                      title={a.name}
                    >
                      <Music size={12} className="shrink-0" /> <span className="truncate">{a.name || 'Sound'}</span>
                    </button>
                    <button
                      className="h-8 w-8 shrink-0 rounded-lg border border-white/10 flex items-center justify-center hover:bg-white/[0.07]"
                      onClick={() => test(a.src, a.volume)}
                      aria-label="Test sound"
                      title="Test sound"
                    >
                      <Play size={12} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          {action?.kind === 'sound' && (
            <div className="mt-3">
              <SliderRow
                label="Volume"
                value={Math.round((action.volume ?? 1) * 100)}
                min={0}
                max={100}
                step={1}
                onChange={(v) => updateLive(ids, { action: { ...action, volume: v / 100 } })}
                onCommit={() => update(ids, { action: { ...action } })}
                format={(v) => `${v}%`}
              />
              <p className="text-[10px] text-white/40 mt-2 leading-relaxed flex items-start gap-1">
                <Volume2 size={11} className="shrink-0 mt-0.5" /> Plays when someone clicks or taps this in Preview /
                Present. Clicking again restarts it.
              </p>
            </div>
          )}
        </div>
      )}

      {tab === 'link' && (
        <div>
          <input
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setUrlError(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyUrl()
            }}
            placeholder="https://example.com"
            className="w-full h-8 rounded-lg bg-white/[0.06] border border-white/10 px-2.5 text-[12px] text-white outline-none focus:border-[#7630D7]"
            aria-label="Link address"
            dir="ltr"
          />
          {urlError && <p className="text-[11px] text-[#FF6B6B] mt-1.5">Enter a web address (https://…) or an email (mailto:…).</p>}
          <div className="flex gap-1.5 mt-2">
            <button className="btn-cv h-8 px-3 text-[11px] inline-flex items-center gap-1" onClick={applyUrl}>
              <Link2 size={12} /> Apply
            </button>
            {action?.kind === 'link' && (
              <button
                className="h-8 px-3 text-[11px] rounded-lg border border-white/10 text-white/70 hover:bg-white/[0.07] inline-flex items-center gap-1"
                onClick={() => {
                  set(undefined)
                  setUrl('')
                  setTab('none')
                }}
              >
                <X size={12} /> Remove
              </button>
            )}
          </div>
          <p className="text-[10px] text-white/40 mt-2 leading-relaxed">Opens in a new tab in Preview / Present.</p>
        </div>
      )}

      {tab === 'none' && (
        <p className="text-[11px] text-white/55 leading-relaxed">
          Clicking this element does nothing. Choose “Play sound” or “Open link” to make it a button — a play
          triangle, a photo, a whole group, anything.
        </p>
      )}
    </ToolbarPopover>
  )
}
