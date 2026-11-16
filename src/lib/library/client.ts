// ─────────────────────────────────────────────────────────────
// library client — browser side of the private content libraries.
// Loads the catalogue once per page load (module cache) and builds
// same-origin file URLs; the server routes do the GitHub work.
// ─────────────────────────────────────────────────────────────

import type { LibraryEntry, LibraryKind, LibraryManifest } from './github-library'

export type { LibraryEntry, LibraryKind, LibraryManifest }

export class LibraryError extends Error {
  code: string
  constructor(message: string, code = 'ERROR') {
    super(message)
    this.code = code
  }
}

const loaded = new Map<LibraryKind, Promise<LibraryManifest>>()

/** Catalogue of one library; cached per page load, retried after a failure. */
export function loadLibraryManifest(kind: LibraryKind): Promise<LibraryManifest> {
  const hit = loaded.get(kind)
  if (hit) return hit
  const p = (async () => {
    const res = await fetch(`/api/library/${kind}/manifest`)
    const data = (await res.json().catch(() => ({}))) as Partial<LibraryManifest> & { error?: string; code?: string }
    if (!res.ok) throw new LibraryError(data.error || `Library unavailable (${res.status}).`, data.code || 'ERROR')
    return { library: kind, updated: data.updated ?? '', items: Array.isArray(data.items) ? data.items : [] }
  })()
  p.catch(() => loaded.delete(kind))
  loaded.set(kind, p)
  return p
}

/** Same-origin URL of one library file (the server proxies GitHub). */
export function libraryFileUrl(kind: LibraryKind, file: string): string {
  return `/api/library/${kind}/file?path=${encodeURIComponent(file)}`
}

/** Case-insensitive match on name / id / category / pack. Empty query keeps everything. */
export function filterLibrary(items: LibraryEntry[], query: string, category: string): LibraryEntry[] {
  const q = query.trim().toLowerCase()
  const words = q ? q.split(/\s+/) : []
  return items.filter((it) => {
    if (category !== 'all' && it.category !== category) return false
    if (!words.length) return true
    const hay = `${it.name} ${it.id} ${it.category} ${it.pack}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}
