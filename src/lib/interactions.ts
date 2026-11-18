import type { AnyElement, ElementAction } from '@/lib/types'

/**
 * Interactions — click / tap behaviour for ANY element in Preview, Present and
 * shared views. Pure helpers live here (unit-tested); the Konva wiring is in
 * canvas/preview-stage.tsx and the editing UI in editor/ActionPopover.tsx.
 */

/** Normalise a user-typed link. Only http(s), mailto and tel are allowed —
 *  `javascript:` / `data:` and friends are rejected (returns null). A bare
 *  "example.com/page" gets https:// in front. */
export function safeActionUrl(raw: string | undefined | null): string | null {
  const v = (raw ?? '').trim()
  if (!v) return null
  if (/^(mailto|tel):/i.test(v)) return v
  if (/^https?:\/\//i.test(v)) {
    try {
      return new URL(v).toString()
    } catch {
      return null
    }
  }
  // any other explicit scheme (javascript:, data:, file:, ...) is refused
  // (host:port without a scheme is refused too — type the https:// part)
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return null
  if (/\s/.test(v)) return null
  try {
    return new URL(`https://${v}`).toString()
  } catch {
    return null
  }
}

/** Does this action have everything it needs to run? */
export function isRunnableAction(a: ElementAction | undefined): a is ElementAction {
  if (!a) return false
  if (a.kind === 'sound') return typeof a.src === 'string' && a.src.trim().length > 0
  if (a.kind === 'link') return safeActionUrl(a.url) !== null
  return false
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Top-most visible element with a runnable action whose bounding box holds
 *  the point. `elements` is in paint order (last = on top); `rectOf` returns
 *  the element's CURRENT on-screen box (so animations are respected) or null. */
export function hitTestAction(
  elements: readonly AnyElement[],
  rectOf: (el: AnyElement) => Rect | null,
  px: number,
  py: number,
  /** a few px of slack so tiny icons are easy to tap on phones */
  slack = 4,
): AnyElement | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i]
    if (el.visible === false || !isRunnableAction(el.action)) continue
    const r = rectOf(el)
    if (!r) continue
    if (px >= r.x - slack && px <= r.x + r.width + slack && py >= r.y - slack && py <= r.y + r.height + slack) {
      return el
    }
  }
  return null
}

/** Plays click-sounds. One <audio> per source; clicking again restarts it.
 *  Pure browser API — `dispose()` stops everything (page change / unmount). */
export class ActionPlayer {
  private audios = new Map<string, HTMLAudioElement>()

  run(action: ElementAction): void {
    if (action.kind === 'link') {
      const url = safeActionUrl(action.url)
      if (url && typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer')
      return
    }
    if (action.kind === 'sound') {
      if (typeof Audio === 'undefined') return
      let a = this.audios.get(action.src)
      if (!a) {
        a = new Audio(action.src)
        a.preload = 'auto'
        this.audios.set(action.src, a)
      }
      a.volume = Math.min(1, Math.max(0, Number.isFinite(action.volume) ? (action.volume as number) : 1))
      try {
        a.currentTime = 0
      } catch {
        /* not seekable yet — plays from the start anyway */
      }
      void a.play().catch(() => {
        /* blocked or failed to load — stay silent, never throw into the UI */
      })
    }
  }

  dispose(): void {
    for (const a of this.audios.values()) {
      a.pause()
      a.removeAttribute('src')
    }
    this.audios.clear()
  }
}
