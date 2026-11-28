'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronsUp, ChevronsDown, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Mobile bottom sheet — slides up from the bottom, covers about half the screen
 * and leaves the design visible above it. It is a layer ABOVE the page (fixed,
 * in a portal), so nothing underneath moves or resizes while it is open.
 *
 *  - drag the handle: up = expand, down = collapse, further down = close
 *  - follows the on-screen keyboard (visualViewport) so the search box is never hidden
 *  - `bottomOffset` docks it above a tab bar (the editor's tool rail)
 */

type Snap = 'half' | 'full'

/** visual-viewport size + keyboard height; setState only when a value really changed. */
function useViewportBox() {
  const [box, setBox] = useState({ h: 0, kb: 0 })
  useEffect(() => {
    const vv = window.visualViewport
    const read = () => {
      const h = Math.round(vv?.height ?? window.innerHeight)
      const kb = Math.max(0, Math.round(window.innerHeight - h - (vv?.offsetTop ?? 0)))
      setBox((p) => (p.h === h && p.kb === kb ? p : { h, kb }))
    }
    read()
    vv?.addEventListener('resize', read)
    vv?.addEventListener('scroll', read)
    window.addEventListener('resize', read)
    return () => {
      vv?.removeEventListener('resize', read)
      vv?.removeEventListener('scroll', read)
      window.removeEventListener('resize', read)
    }
  }, [])
  return box
}

export interface BottomSheetProps {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  /** CSS length the sheet sits above (e.g. the editor's bottom tab bar) */
  bottomOffset?: string
  /** the same offset in px — used only to size the sheet */
  bottomOffsetPx?: number
  /** none: the page stays fully interactive · clear: tap outside closes · dim: dimmed + tap outside closes */
  backdrop?: 'none' | 'clear' | 'dim'
  /** half: ~half the screen · auto: as tall as its content (capped) */
  height?: 'half' | 'auto'
  /** show the expand/collapse control and allow dragging up */
  expandable?: boolean
  /** let the sheet scroll its content (turn off when the child scrolls itself) */
  scroll?: boolean
  zIndex?: number
  className?: string
}

export function BottomSheet({
  open,
  onClose,
  title,
  children,
  bottomOffset = '0px',
  bottomOffsetPx = 0,
  backdrop = 'clear',
  height = 'half',
  expandable = true,
  scroll = true,
  zIndex = 70,
  className,
}: BottomSheetProps) {
  const [snap, setSnap] = useState<Snap>('half')
  const [drag, setDrag] = useState(0)
  const [mounted, setMounted] = useState(false)
  const dragRef = useRef<{ startY: number; moved: boolean } | null>(null)
  const { h: vh, kb } = useViewportBox()

  useEffect(() => setMounted(true), [])
  // every opening starts at the half height
  useEffect(() => {
    if (open) setSnap('half')
  }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    dragRef.current = { startY: e.clientY, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }, [])
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const dy = e.clientY - d.startY
    if (Math.abs(dy) > 4) d.moved = true
    setDrag(dy)
  }, [])
  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      const d = dragRef.current
      dragRef.current = null
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
      const dy = e.clientY - (d?.startY ?? e.clientY)
      setDrag(0)
      if (!d?.moved) return
      if (dy > 120 || (dy > 60 && snap === 'half')) onClose()
      else if (dy > 50 && snap === 'full') setSnap('half')
      else if (dy < -50 && expandable) setSnap('full')
    },
    [snap, expandable, onClose],
  )

  if (!open || !mounted) return null

  const keyboardUp = kb > 80
  // room between the top bar (56px) and whatever the sheet sits on
  const bottomPx = keyboardUp ? kb : bottomOffsetPx
  const avail = Math.max(240, (vh || window.innerHeight) - 56 - bottomPx - 8)
  const fixedH = snap === 'full' ? avail : Math.round(Math.min(avail, (vh || window.innerHeight) * 0.5))
  const style: React.CSSProperties = {
    bottom: keyboardUp ? kb : bottomOffset,
    zIndex,
    ...(height === 'auto' && snap === 'half'
      ? { maxHeight: Math.round(Math.min(avail, (vh || window.innerHeight) * 0.7)) }
      : { height: fixedH }),
  }

  return createPortal(
    <>
      {backdrop !== 'none' && (
        <div
          className={cn('fixed inset-0', backdrop === 'dim' ? 'bg-black/45' : 'bg-transparent')}
          style={{ zIndex: zIndex - 1 }}
          onClick={onClose}
          onContextMenu={(e) => {
            e.preventDefault()
            onClose()
          }}
          aria-hidden
        />
      )}
      <div
        role="dialog"
        aria-label={title || 'Panel'}
        className={cn(
          'cv-sheet-up fixed inset-x-0 flex flex-col rounded-t-[20px] border border-b-0 border-white/10 bg-[#16181D] text-[#EDEEF2] shadow-[0_-12px_40px_rgba(0,0,0,0.5)]',
          bottomOffset === '0px' && !keyboardUp && 'pb-[env(safe-area-inset-bottom)]',
          className,
        )}
        style={style}
      >
        <div
          className="flex min-h-0 flex-1 flex-col"
          style={{ transform: drag ? `translateY(${Math.max(drag, -40)}px)` : undefined, transition: drag ? 'none' : 'transform 0.18s ease-out' }}
        >
          {/* handle + title: this whole strip is the drag area */}
          <div
            className="shrink-0 select-none touch-none"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-white/25" aria-hidden />
            <div className="flex items-center gap-1 px-4 pb-2 pt-1.5">
              <h2 className="min-w-0 flex-1 truncate text-[15px] font-bold text-white">{title}</h2>
              {expandable && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setSnap((s) => (s === 'half' ? 'full' : 'half'))}
                  className="grid h-9 w-9 place-items-center rounded-full text-white/65 hover:bg-white/10 hover:text-white"
                  aria-label={snap === 'half' ? 'Expand' : 'Collapse'}
                >
                  {snap === 'half' ? <ChevronsUp size={18} /> : <ChevronsDown size={18} />}
                </button>
              )}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onClose}
                className="grid h-9 w-9 place-items-center rounded-full text-white/65 hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
          </div>
          <div className={cn('min-h-0 flex-1 border-t border-white/[0.07]', scroll ? 'overflow-y-auto overscroll-contain cv-scroll-dark' : 'overflow-hidden')}>{children}</div>
        </div>
      </div>
    </>,
    document.body,
  )
}
