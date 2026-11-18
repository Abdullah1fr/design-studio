import { describe, expect, it } from 'vitest'
import type { AnyElement } from '@/lib/types'
import { hitTestAction, isRunnableAction, safeActionUrl } from './interactions'

const el = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, type: 'shape', x: 0, y: 0, width: 100, height: 100, visible: true, ...extra }) as unknown as AnyElement

describe('safeActionUrl', () => {
  it('accepts http(s), mailto and tel', () => {
    expect(safeActionUrl('https://example.com/a')).toBe('https://example.com/a')
    expect(safeActionUrl('mailto:a@b.com')).toBe('mailto:a@b.com')
    expect(safeActionUrl('tel:+20100')).toBe('tel:+20100')
  })
  it('adds https:// to a bare domain', () => {
    expect(safeActionUrl('example.com/page')).toBe('https://example.com/page')
  })
  it('rejects dangerous schemes and junk', () => {
    expect(safeActionUrl('javascript:alert(1)')).toBeNull()
    expect(safeActionUrl('JaVaScRiPt:alert(1)')).toBeNull()
    expect(safeActionUrl('data:text/html,<b>x</b>')).toBeNull()
    expect(safeActionUrl('   ')).toBeNull()
    expect(safeActionUrl(undefined)).toBeNull()
    expect(safeActionUrl('not a url')).toBeNull()
  })
})

describe('isRunnableAction', () => {
  it('needs a source / valid url', () => {
    expect(isRunnableAction({ kind: 'sound', src: '/api/media/abc' })).toBe(true)
    expect(isRunnableAction({ kind: 'sound', src: ' ' })).toBe(false)
    expect(isRunnableAction({ kind: 'link', url: 'javascript:1' })).toBe(false)
    expect(isRunnableAction(undefined)).toBe(false)
  })
})

describe('hitTestAction', () => {
  const sound = { kind: 'sound' as const, src: '/x.mp3' }
  const rects: Record<string, { x: number; y: number; width: number; height: number }> = {
    a: { x: 0, y: 0, width: 200, height: 200 },
    b: { x: 50, y: 50, width: 40, height: 40 },
  }
  const rectOf = (e: AnyElement) => rects[e.id] ?? null

  it('returns the top-most element under the point', () => {
    const els = [el('a', { action: sound }), el('b', { action: sound })]
    expect(hitTestAction(els, rectOf, 60, 60)?.id).toBe('b')
    expect(hitTestAction(els, rectOf, 150, 150)?.id).toBe('a')
  })
  it('ignores hidden elements and elements without an action', () => {
    const els = [el('a', { action: sound }), el('b', { action: sound, visible: false })]
    expect(hitTestAction(els, rectOf, 60, 60)?.id).toBe('a')
    expect(hitTestAction([el('a')], rectOf, 10, 10)).toBeNull()
  })
  it('misses outside every box (beyond the slack)', () => {
    expect(hitTestAction([el('a', { action: sound })], rectOf, 300, 300)).toBeNull()
  })
  it('gives a little slack for small touch targets', () => {
    expect(hitTestAction([el('b', { action: sound })], rectOf, 92, 70)?.id).toBe('b')
  })
})
