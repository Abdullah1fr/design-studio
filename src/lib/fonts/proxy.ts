// First-party font delivery (the pure part). Browsers ask THIS server for the
// font CSS (/api/fonts/css) and files (/api/fonts/file); the server fetches from
// Google and the CDN caches the answer. Everything is validated against the
// shipped catalog, so the relay can never be pointed anywhere else (no open
// relay / SSRF).

import { FONTS } from './catalog'

const KNOWN = new Set(FONTS.map((f) => f.family))
export const MAX_FAMILIES_PER_REQUEST = 80

/** "Cairo:wght@400;700" | "Abril Fatface" → upstream "family=" fragment, or null */
export function upstreamFamilyParam(raw: string): string | null {
  const [name, axis, ...rest] = raw.split(':')
  if (rest.length || !name || !KNOWN.has(name)) return null
  if (axis !== undefined && !/^wght@[1-9]00(;[1-9]00)*$/.test(axis)) return null
  return `family=${name.replace(/ /g, '+')}${axis ? ':' + axis : ''}`
}

export function buildUpstreamCssUrl(rawFamilies: string[]): string | null {
  if (!rawFamilies.length || rawFamilies.length > MAX_FAMILIES_PER_REQUEST) return null
  const parts: string[] = []
  for (const raw of rawFamilies) {
    const p = upstreamFamilyParam(raw)
    if (!p) return null
    parts.push(p)
  }
  return 'https://fonts.googleapis.com/css2?' + parts.join('&') + '&display=swap'
}

/** point every gstatic file URL in a stylesheet at our own file route */
export function rewriteFontCss(css: string): string {
  return css.replace(/https:\/\/fonts\.gstatic\.com(\/[^)'"\s]+)/g, (_m, pq: string) => `/api/fonts/file?p=${encodeURIComponent(pq)}`)
}

export function isSafeGstaticPath(p: string | null): p is string {
  if (!p || p.length > 600 || !p.startsWith('/')) return false
  if (p.includes('..') || p.includes('//') || p.includes('\\')) return false
  return /^\/[A-Za-z0-9_\-./]+(\?[A-Za-z0-9_\-.=&%~]*)?$/.test(p)
}
