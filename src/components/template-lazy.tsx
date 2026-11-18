'use client'

import { memo, useEffect, useRef, useState } from 'react'
import { DesignPreview } from '@/components/design-preview'
import { ensureDocumentFonts } from '@/lib/fonts/loader'
import { cn } from '@/lib/utils'

/**
 * Renders `items` a few at a time. Only the first `step` cards exist in the DOM
 * (and download anything); the next batch is added when the bottom sentinel
 * nears the viewport, so a weak connection only pays for what is on screen.
 */
export function ProgressiveGrid<T>({
  items,
  step = 12,
  className,
  children,
}: {
  items: T[]
  step?: number
  className?: string
  children: (item: T) => React.ReactNode
}) {
  const [count, setCount] = useState(step)
  const sentinel = useRef<HTMLDivElement>(null)
  // a new list (category / search changed) starts over from the first batch
  useEffect(() => setCount(step), [items, step])

  const more = count < items.length
  useEffect(() => {
    const el = sentinel.current
    if (!el || !more) return
    if (typeof IntersectionObserver === 'undefined') { setCount(items.length); return }
    const io = new IntersectionObserver(
      (entries) => { if (entries.some((e) => e.isIntersecting)) setCount((c) => Math.min(items.length, c + step)) },
      { rootMargin: '500px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [more, count, items.length, step])

  return (
    <>
      <div className={className}>{items.slice(0, count).map(children)}</div>
      {more && <div ref={sentinel} className="h-8" aria-hidden="true" />}
    </>
  )
}

/**
 * v0.7 rendering performance: preview thumbnails mount their Konva stage only
 * when scrolled near the viewport (IntersectionObserver). With a 60+ template
 * library this keeps the panel scroll buttery and the DOM light — only the
 * visible cards pay the canvas cost.
 */
export const LazyPreview = memo(function LazyPreview({ page, width, height }: { page: import('@/lib/types').PageData; width: number; height: number }) {
  const ref = useRef<HTMLDivElement>(null)
  // environments without IntersectionObserver (old browsers, tests) render eagerly
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined')

  // v0.17 (Wave 2): cards use their own typefaces — load them on demand
  // so thumbnails render true to the design (not in fallback serif)
  useEffect(() => {
    if (visible) ensureDocumentFonts([page])
  }, [visible, page])

  useEffect(() => {
    const el = ref.current
    if (!el || visible) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true)
          io.disconnect()
        }
      },
      { rootMargin: '200px 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [visible])

  return (
    <div ref={ref} className={cn('w-full h-full', !visible && 'cv-skeleton')}>
      {visible ? <DesignPreview page={page} width={width} height={height} /> : null}
    </div>
  )
})

