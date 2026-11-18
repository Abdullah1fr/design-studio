import { afterEach, describe, expect, it, vi } from 'vitest'
import { createShapeElement, type ElementAction, type PageData } from '@/lib/types'
import { exportPageToSVG } from '@/lib/svg-export'
import { buildInteractiveHtml, exportInteractiveHtml, resolveActionSounds, safeJsonForScript } from './html-export'

const page = (elements: PageData['elements']): PageData =>
  ({ id: 'p1', background: { type: 'solid', color: '#ffffff' }, elements }) as PageData

afterEach(() => vi.unstubAllGlobals())

describe('svg-export action wrapping', () => {
  const btn = { ...createShapeElement('ellipse', { x: 10, y: 10, width: 100, height: 100 }), action: { kind: 'sound', src: '/api/media/a1' } as ElementAction }
  const plain = createShapeElement('rect', { x: 200, y: 10, width: 50, height: 50 })

  it('plain export is untouched (no data-ds-action)', () => {
    expect(exportPageToSVG(page([btn, plain]), 1080, 1080)).not.toContain('data-ds-action')
  })
  it('interactive mode wraps only action elements and collects them in order', () => {
    const actions: ElementAction[] = []
    const svg = exportPageToSVG(page([plain, btn]), 1080, 1080, { actions })
    expect(actions).toHaveLength(1)
    expect(svg).toContain('data-ds-action="0"')
    expect((svg.match(/data-ds-action/g) ?? []).length).toBe(1)
  })
  it('skips hidden elements and unrunnable actions', () => {
    const actions: ElementAction[] = []
    const hidden = { ...btn, visible: false }
    const bad = { ...btn, action: { kind: 'link', url: 'javascript:alert(1)' } as ElementAction }
    const svg = exportPageToSVG(page([hidden, bad]), 1080, 1080, { actions })
    expect(actions).toHaveLength(0)
    expect(svg).not.toContain('data-ds-action')
  })
})

describe('buildInteractiveHtml', () => {
  it('escapes the title and cannot be broken out of the data script', () => {
    const html = buildInteractiveHtml({
      title: '</title><script>alert(1)</script>',
      svgs: ['<svg xmlns="http://www.w3.org/2000/svg"></svg>'],
      actions: [[{ kind: 'sound', src: 'data:audio/mpeg;base64,AAAA', name: '</script><script>alert(2)' }]],
    })
    expect(html).not.toContain('<script>alert(1)')
    expect(html).not.toContain('</script><script>alert(2)')
    // exactly two <script> tags: the JSON blob and our viewer
    expect((html.match(/<script/g) ?? []).length).toBe(2)
  })
  it('re-validates link actions and drops unsafe ones to an empty url', () => {
    const html = buildInteractiveHtml({
      title: 't',
      svgs: ['<svg/>'],
      actions: [[{ kind: 'link', url: 'javascript:alert(1)' }, { kind: 'link', url: 'example.com' }]],
    })
    expect(html).not.toContain('javascript:alert')
    expect(html).toContain('https://example.com/')
  })
  it('shows page navigation only for multi-page designs and strips the XML prolog', () => {
    const one = buildInteractiveHtml({ title: 't', svgs: ['<?xml version="1.0"?>\n<svg/>'], actions: [[]] })
    expect(one).not.toContain('id="ds-prev"')
    expect(one).not.toContain('<?xml')
    const two = buildInteractiveHtml({ title: 't', svgs: ['<svg/>', '<svg/>'], actions: [[], []] })
    expect(two).toContain('id="ds-prev"')
  })
})

describe('safeJsonForScript', () => {
  it('escapes angle brackets, ampersands and line separators', () => {
    const out = safeJsonForScript({ a: '</script>&\u2028' })
    expect(out).not.toMatch(/[<>&\u2028]/)
    expect(JSON.parse(out).a).toBe('</script>&\u2028')
  })
})

describe('resolveActionSounds', () => {
  it('embeds small sounds as data URLs and shares one fetch per source', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3, 4]), { headers: { 'content-type': 'audio/mpeg' } }))
    vi.stubGlobal('fetch', fetchMock)
    const a: ElementAction = { kind: 'sound', src: '/api/media/x' }
    const r = await resolveActionSounds([a, { ...a, volume: 0.5 }, { kind: 'link', url: 'https://a.com' }], 'https://ds.example')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(r.inlined).toBe(2)
    expect(r.linked).toBe(0)
    expect((r.actions[0] as { src: string }).src.startsWith('data:audio/mpeg;base64,')).toBe(true)
    expect(r.actions[2]).toEqual({ kind: 'link', url: 'https://a.com' })
  })
  it('falls back to an absolute URL when the fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    const r = await resolveActionSounds([{ kind: 'sound', src: '/api/media/x' }], 'https://ds.example')
    expect(r.linked).toBe(1)
    expect((r.actions[0] as { src: string }).src).toBe('https://ds.example/api/media/x')
  })
})

describe('exportInteractiveHtml', () => {
  it('end to end: a play button page becomes a working html string', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([9, 9]), { headers: { 'content-type': 'audio/wav' } })))
    const btn = { ...createShapeElement('ellipse', { x: 10, y: 10, width: 100, height: 100 }), action: { kind: 'sound', src: '/api/media/s1', volume: 0.8 } as ElementAction }
    const r = await exportInteractiveHtml({ pages: [page([btn])], designWidth: 1080, designHeight: 1080, title: 'Vocab', origin: 'https://ds.example' })
    expect(r.actions).toBe(1)
    expect(r.soundsInlined).toBe(1)
    expect(r.html).toContain('data-ds-action="0"')
    expect(r.html).toContain('data:audio/wav;base64,')
  })
})
