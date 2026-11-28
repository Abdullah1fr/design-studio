'use client'

import { useRef, useState } from 'react'
import { ChevronUp, ChevronDown, ChevronsUp, ChevronsDown, Lock, LockOpen, Eye, EyeOff, Trash2, Type, Image as ImageIcon, Square, Minus, Smile, PenTool, Group as GroupIcon, Ungroup, Table2, Frame as FrameIcon, ExternalLink, BarChart3, GripVertical, Copy, Pencil, ListChecks } from 'lucide-react'
import { useEditorStore, currentPageData } from '@/store/editor-store'
import { cn } from '@/lib/utils'
import type { AnyElement } from '@/lib/types'
import { CHART_KIND_LABELS } from '@/lib/types'

function elementIcon(el: AnyElement) {
  switch (el.type) {
    case 'text': return Type
    case 'image': return ImageIcon
    case 'line': return Minus
    case 'stroke': return PenTool
    case 'sticker': return Smile
    case 'path': return PenTool
    case 'group': return GroupIcon
    case 'table': return Table2
    case 'frame': return FrameIcon
    case 'embed': return ExternalLink
    case 'chart': return BarChart3
    default: return Square
  }
}

function elementLabel(el: AnyElement): string {
  if (el.name) return el.name
  if (el.type === 'text') return (el.text || 'Text').slice(0, 26) || 'Text'
  if (el.type === 'sticker') return `Sticker ${el.char}`
  if (el.type === 'image') return 'Image'
  if (el.type === 'line') return 'Line'
  if (el.type === 'stroke') return 'Stroke'
  if (el.type === 'path') return 'Graphic'
  if (el.type === 'group') return 'Group'
  if (el.type === 'table') return 'Table'
  if (el.type === 'frame') return el.src ? 'Frame' : 'Empty frame'
  if (el.type === 'embed') return 'Embed card'
  if (el.type === 'chart') return CHART_KIND_LABELS[el.kind] ?? 'Chart'
  return el.type.charAt(0).toUpperCase() + el.type.slice(1)
}

/** one action in the bottom bar — 44px touch target */
function BarBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        'flex h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[10px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-30',
        danger ? 'text-red-300 hover:bg-red-500/15' : 'text-white/80 hover:bg-white/10',
      )}
    >
      {children}
      <span className="leading-none">{label}</span>
    </button>
  )
}

export function LayersPanel() {
  const pages = useEditorStore((s) => s.pages)
  const currentPage = useEditorStore((s) => s.currentPage)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const setSelection = useEditorStore((s) => s.setSelection)
  const selectToggle = useEditorStore((s) => s.selectToggle)
  const moveLayer = useEditorStore((s) => s.moveLayer)
  const reorderLayer = useEditorStore((s) => s.reorderLayer)
  const setLock = useEditorStore((s) => s.setLock)
  const setVisible = useEditorStore((s) => s.setVisible)
  const deleteSelection = useEditorStore((s) => s.deleteSelection)
  const duplicateSelection = useEditorStore((s) => s.duplicateSelection)
  const groupSelection = useEditorStore((s) => s.groupSelection)
  const ungroupSelection = useEditorStore((s) => s.ungroupSelection)
  const updateElements = useEditorStore((s) => s.updateElements)

  /** inline rename — double-click a name, or press Rename in the bar */
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null)
  /** touch-friendly multi-select: while on, a tap adds / removes a layer */
  const [multi, setMulti] = useState(false)
  /** drag-to-reorder state (display index of the row being dragged / hovered) */
  const [drag, setDrag] = useState<{ id: string; over: number } | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const page = currentPageData({ pages, currentPage })
  // render top layer first
  const ordered = [...page.elements].reverse()
  const n = ordered.length

  const commitRename = () => {
    if (!renaming) return
    const value = renaming.value.trim()
    // an empty name falls back to the auto label (undefined)
    updateElements([renaming.id], { name: value || undefined })
    setRenaming(null)
  }

  const pick = (id: string, additive: boolean) => {
    if (additive || multi) selectToggle(id)
    else setSelection([id])
  }

  // ── drag to reorder (works with mouse, finger and pen) ──
  const rowAt = (clientX: number, clientY: number): number | null => {
    const el = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('[data-layer-index]')
    if (!el || !listRef.current?.contains(el)) return null
    return Number(el.dataset.layerIndex)
  }
  const onGripDown = (e: React.PointerEvent, id: string, index: number) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id, over: index })
  }
  const onGripMove = (e: React.PointerEvent) => {
    if (!drag) return
    const over = rowAt(e.clientX, e.clientY)
    if (over !== null && over !== drag.over) setDrag({ id: drag.id, over })
    // keep the list scrolling while the finger is near its top / bottom edge
    const box = listRef.current?.getBoundingClientRect()
    if (box) {
      if (e.clientY < box.top + 36) listRef.current!.scrollTop -= 10
      else if (e.clientY > box.bottom - 36) listRef.current!.scrollTop += 10
    }
  }
  const onGripUp = (e: React.PointerEvent) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (drag) {
      // display index → index in the elements array (the list is reversed)
      const target = n - 1 - drag.over
      reorderLayer(drag.id, Math.max(0, Math.min(n - 1, target)))
    }
    setDrag(null)
  }

  const sel = page.elements.filter((e) => selectedIds.includes(e.id))
  const one = sel.length === 1 ? sel[0] : null
  const allLocked = sel.length > 0 && sel.every((e) => e.locked)
  const hasGroup = sel.some((e) => e.type === 'group')

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-white/[0.07] px-4 pb-2.5 pt-4 max-md:pt-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold max-md:hidden">Layers</h3>
          <p className="text-xs text-white/50 max-md:mt-0">
            {n === 0 ? 'No layers yet' : `${n} layer${n === 1 ? '' : 's'} · top of the list is in front`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMulti((m) => !m)}
          aria-pressed={multi}
          className={cn(
            'flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
            multi ? 'border-[#7630D7] bg-[#7630D7]/25 text-white' : 'border-white/12 text-white/70 hover:bg-white/10',
          )}
        >
          <ListChecks size={14} /> Select
        </button>
      </div>

      <div ref={listRef} className="cv-scroll-dark min-h-0 flex-1 overflow-y-auto p-2" role="listbox" aria-label="Layers" aria-multiselectable>
        {n === 0 && <div className="pt-10 text-center text-xs text-white/40">Nothing on this page yet.<br />Add text, shapes or images.</div>}
        {ordered.map((el, di) => {
          const Icon = elementIcon(el)
          const selected = selectedIds.includes(el.id)
          const dragging = drag?.id === el.id
          const dropHere = drag && drag.over === di && !dragging
          return (
            <div
              key={el.id}
              data-layer-index={di}
              role="option"
              aria-selected={selected}
              className={cn(
                'group relative flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl px-1.5 text-sm transition-colors',
                selected ? 'bg-[#7630D7]/25 text-white' : 'text-white/75 hover:bg-white/[0.06]',
                dragging && 'opacity-40',
                dropHere && 'ring-2 ring-[#02C0CC]/80',
              )}
              onClick={(e) => pick(el.id, e.shiftKey || e.metaKey || e.ctrlKey)}
            >
              <span
                className="grid h-10 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-white/35 hover:text-white/70 active:cursor-grabbing"
                onPointerDown={(e) => onGripDown(e, el.id, di)}
                onPointerMove={onGripMove}
                onPointerUp={onGripUp}
                onPointerCancel={() => setDrag(null)}
                onClick={(e) => e.stopPropagation()}
                aria-label="Drag to reorder"
                title="Drag to reorder"
              >
                <GripVertical size={15} />
              </span>
              <Icon size={15} className="shrink-0" />
              {renaming?.id === el.id ? (
                <input
                  autoFocus
                  value={renaming.value}
                  onChange={(e) => setRenaming((r) => (r ? { ...r, value: e.target.value } : r))}
                  onBlur={commitRename}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') commitRename()
                    if (e.key === 'Escape') setRenaming(null)
                  }}
                  className="h-8 min-w-0 flex-1 rounded-md border border-[#7630D7] bg-white/10 px-2 text-[13px] outline-none"
                  aria-label="Layer name"
                  maxLength={60}
                />
              ) : (
                <span
                  className={cn('min-w-0 flex-1 truncate px-1', !el.visible && 'opacity-40')}
                  title="Double-click to rename"
                  onDoubleClick={(e) => {
                    e.stopPropagation()
                    setRenaming({ id: el.id, value: el.name ?? elementLabel(el) })
                  }}
                >
                  {elementLabel(el)}
                </span>
              )}
              {/* always visible: there is no hover on a phone */}
              <button
                className={cn('grid h-10 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/10', el.locked ? 'text-[#FBBF24]' : 'text-white/45')}
                title={el.locked ? 'Unlock' : 'Lock'}
                aria-label={el.locked ? 'Unlock layer' : 'Lock layer'}
                onClick={(e) => { e.stopPropagation(); setLock([el.id], !el.locked) }}
              >
                {el.locked ? <Lock size={15} /> : <LockOpen size={15} />}
              </button>
              <button
                className={cn('grid h-10 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/10', el.visible ? 'text-white/45' : 'text-white/80')}
                title={el.visible ? 'Hide' : 'Show'}
                aria-label={el.visible ? 'Hide layer' : 'Show layer'}
                onClick={(e) => { e.stopPropagation(); setVisible([el.id], !el.visible) }}
              >
                {el.visible ? <Eye size={15} /> : <EyeOff size={15} />}
              </button>
            </div>
          )
        })}
      </div>

      {/* actions for the selected layer(s) — big buttons, scrolls sideways on a narrow phone */}
      <div className="shrink-0 border-t border-white/[0.07] bg-[#1A1C23] px-2 py-1.5">
        <div className="cv-tabscroll flex items-center gap-0.5 overflow-x-auto">
          <BarBtn label="Front" disabled={!one} onClick={() => one && moveLayer(one.id, 'front')}><ChevronsUp size={16} /></BarBtn>
          <BarBtn label="Up" disabled={!one} onClick={() => one && moveLayer(one.id, 'up')}><ChevronUp size={16} /></BarBtn>
          <BarBtn label="Down" disabled={!one} onClick={() => one && moveLayer(one.id, 'down')}><ChevronDown size={16} /></BarBtn>
          <BarBtn label="Back" disabled={!one} onClick={() => one && moveLayer(one.id, 'back')}><ChevronsDown size={16} /></BarBtn>
          <span className="mx-1 h-6 w-px shrink-0 bg-white/10" aria-hidden />
          <BarBtn label="Group" disabled={sel.length < 2} onClick={groupSelection}><GroupIcon size={16} /></BarBtn>
          <BarBtn label="Ungroup" disabled={!hasGroup} onClick={ungroupSelection}><Ungroup size={16} /></BarBtn>
          <BarBtn label="Duplicate" disabled={sel.length === 0} onClick={duplicateSelection}><Copy size={16} /></BarBtn>
          <BarBtn label="Rename" disabled={!one} onClick={() => one && setRenaming({ id: one.id, value: one.name ?? elementLabel(one) })}><Pencil size={16} /></BarBtn>
          <BarBtn label={allLocked ? 'Unlock' : 'Lock'} disabled={sel.length === 0} onClick={() => setLock(sel.map((e) => e.id), !allLocked)}>
            {allLocked ? <LockOpen size={16} /> : <Lock size={16} />}
          </BarBtn>
          <BarBtn label="Delete" danger disabled={sel.length === 0} onClick={deleteSelection}><Trash2 size={16} /></BarBtn>
        </div>
      </div>
    </div>
  )
}
