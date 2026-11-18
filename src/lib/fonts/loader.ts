// ─────────────────────────────────────────────────────────────
// Canvix on-demand font loader (v0.17 Wave 2).
//
// With a 369-family catalog, preloading everything is off the table.
// The historic 63 families stay on the layout <link>; every other
// family loads here the moment it is previewed or used:
//
//   ensureFontLoaded('Shrikhand')            — css2 <link> injection
//   ensureDocumentFonts(pages)               — scan a document's text
//   registerCustomFont(family, url, format)  — FontFace from /api/media
//
// Konva stages don't redraw on webfont arrival, so after a font
// settles we broadcast `canvix:fonts-loaded`; CanvasStage listens
// and batchDraws.
// ─────────────────────────────────────────────────────────────

import { FONTS, PRELOADED_FONTS } from './catalog'
import type { PageData } from '../types'
import { SELF_HOSTED, fontSlug } from './hosting'

const KNOWN = new Set(FONTS.map((f) => f.family))

/** css2 axis string for a family ('400;700' etc.) */
export function weightAxisFor(family: string): string {
  const entry = FONTS.find((f) => f.family === family)
  return (entry?.weights ?? '400,700').split(',').join(';')
}

function broadcastFontsLoaded() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('canvix:fonts-loaded'))
}

// family → promise that settles when its stylesheet has arrived. A family
// that is in here has been requested; one whose sheet failed is removed so it
// can be retried on the next call.
const cssReady = new Map<string, Promise<void>>()
// families already forced into memory for the canvas
const forced = new Set<string>()
// Latin + Arabic sample so BOTH unicode-range subsets of a Google font are
// fetched (otherwise Arabic glyphs on the canvas draw in a fallback face)
const SAMPLE = 'AaBb أبجد'
const CHUNK = 12

/**
 * A stylesheet <link> only DECLARES a font; the file downloads when the DOM
 * first paints with it. Konva draws on a <canvas>, which does not reliably
 * trigger that download — so a freshly picked font could stay in the fallback
 * face until something else happened to use it. Forcing the load (regular +
 * bold, Latin + Arabic sample) and then telling the canvas to redraw fixes it.
 */
function forceLoad(family: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return Promise.resolve()
  if (forced.has(family)) return Promise.resolve()
  forced.add(family)
  return Promise.all(
    ['400', '700'].map((w) => document.fonts.load(`${w} 16px "${family}"`, SAMPLE).catch(() => [])),
  ).then(() => {
    broadcastFontsLoaded()
  })
}

// families whose stylesheet failed even when requested alone (unknown name,
// offline…). Not retried in this session so a list never spams the network.
const failed = new Set<string>()

/** first-party relay (/api/fonts/css) — the browser never has to reach Google;
 *  'direct' is the last-resort fallback when the relay itself is unavailable */
function cssHref(families: string[], mode: 'proxy' | 'direct'): string {
  const base = mode === 'proxy' ? '/api/fonts/css?' : 'https://fonts.googleapis.com/css2?'
  return (
    base +
    families.map((f) => `family=${mode === 'proxy' ? encodeURIComponent(f) : f.replace(/ /g, '+')}:wght@${weightAxisFor(f)}`).join('&') +
    '&display=swap'
  )
}

/**
 * Request the stylesheet for up to CHUNK families in ONE request.
 *   1. the batch goes through our own relay;
 *   2. if it fails (one bad family fails the combined request) it is retried family by family;
 *   3. a family the relay cannot serve gets one direct attempt at Google;
 *   4. only a family that fails all of that is marked failed.
 */
function injectChunk(families: string[], mode0: 'local' | 'proxy' | 'direct' = SELF_HOSTED ? 'local' : 'proxy'): Promise<void> {
  if (mode0 === 'local') {
    // self-hosted: one small stylesheet per family; a missing one falls back to the relay
    const ready = Promise.all(
      families.map(
        (f) =>
          new Promise<void>((resolve) => {
            const link = document.createElement('link')
            link.rel = 'stylesheet'
            link.href = `/fonts/css/${fontSlug(f)}.css`
            link.onload = () => resolve()
            link.onerror = () => {
              link.remove()
              cssReady.delete(f)
              void injectChunk([f], 'proxy').then(() => resolve())
            }
            document.head.appendChild(link)
          }),
      ),
    ).then(() => undefined)
    for (const f of families) cssReady.set(f, ready)
    return ready
  }
  const mode: 'proxy' | 'direct' = mode0
  const ready = new Promise<void>((resolve) => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = cssHref(families, mode)
    link.onload = () => resolve()
    link.onerror = () => {
      link.remove()
      if (families.length > 1) {
        for (const f of families) cssReady.delete(f)
        void Promise.all(families.map((f) => injectChunk([f], mode))).then(() => resolve())
      } else if (mode === 'proxy') {
        cssReady.delete(families[0])
        void injectChunk(families, 'direct').then(() => resolve())
      } else {
        cssReady.delete(families[0])
        failed.add(families[0])
        resolve()
      }
    }
    document.head.appendChild(link)
  })
  for (const f of families) cssReady.set(f, ready)
  return ready
}

/**
 * Load Google-font families on demand, batching their stylesheets.
 *   force: false → previews (the browser fetches a file only for what is drawn)
 *   force: true  → also pull the faces into memory and redraw the canvas
 * No-op for preloaded families, SSR and custom uploads (registerCustomFont).
 */
export function ensureFontsLoaded(families: string[], opts: { force?: boolean } = {}): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  const unique = [...new Set(families.filter(Boolean))]
  const fresh = unique.filter((f) => !PRELOADED_FONTS.has(f) && !cssReady.has(f) && !failed.has(f) && KNOWN.has(f))
  for (let i = 0; i < fresh.length; i += CHUNK) injectChunk(fresh.slice(i, i + CHUNK))
  if (!opts.force) return Promise.resolve()
  return Promise.all(unique.map((f) => (cssReady.get(f) ?? Promise.resolve()).then(() => forceLoad(f)))).then(
    () => undefined,
  )
}

/** Load one family for use on the canvas (stylesheet + face + redraw). */
export function ensureFontLoaded(family: string): void {
  void ensureFontsLoaded([family], { force: true })
}

/**
 * Ensure every font family used by a document's text elements (including text
 * inside groups) is loaded — editor open, template apply, preview mount.
 */
export function ensureDocumentFonts(pages: PageData[] | undefined): void {
  if (!pages?.length) return
  const families = new Set<string>()
  const walk = (els: ReadonlyArray<unknown> | undefined) => {
    for (const el of els ?? []) {
      const e = el as { type?: string; fontFamily?: string; children?: unknown[] }
      if (e.type === 'text' && e.fontFamily) families.add(e.fontFamily)
      else if (e.type === 'group' && Array.isArray(e.children)) walk(e.children)
    }
  }
  for (const page of pages) walk(page.elements)
  if (families.size) void ensureFontsLoaded([...families], { force: true })
}

// ── custom (uploaded) fonts ───────────────────────────────────

export interface CustomFont {
  id: string
  family: string
  url: string
  format: string
}

const customRegistered = new Map<string, Promise<void>>()

/** register an uploaded font with the document FontFace set */
export function registerCustomFont(font: CustomFont): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  const existing = customRegistered.get(font.id)
  if (existing) return existing
  const p = (async () => {
    const res = await fetch(font.url)
    if (!res.ok) throw new Error(`font fetch failed (${res.status})`)
    const buf = await res.arrayBuffer()
    const face = new FontFace(font.family, buf, { weight: '400 700' })
    await face.load()
    document.fonts.add(face)
    broadcastFontsLoaded()
  })().catch((err) => {
    // failed registrations may be retried on next panel open
    customRegistered.delete(font.id)
    throw err
  })
  customRegistered.set(font.id, p)
  return p
}

/** fetch the caller's uploaded fonts and register them all */
export async function loadCustomFonts(): Promise<CustomFont[]> {
  if (typeof window === 'undefined') return []
  try {
    const res = await fetch('/api/fonts/custom', { cache: 'no-store' })
    if (!res.ok) return []
    const fonts = (await res.json()) as { fonts?: CustomFont[] }
    await Promise.allSettled((fonts.fonts ?? []).map((f) => registerCustomFont(f)))
    return fonts.fonts ?? []
  } catch {
    return []
  }
}
