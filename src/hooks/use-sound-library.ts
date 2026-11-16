'use client'

import { useEffect, useState } from 'react'
import { loadLibraryManifest, type LibraryEntry } from '@/lib/library/client'

export type SoundLibraryState =
  | { kind: 'loading' }
  | { kind: 'ready'; items: LibraryEntry[] }
  | { kind: 'error'; message: string; code: string }

/** The sound catalogue (private GitHub library) — loaded once per page load. */
export function useSoundLibrary(): SoundLibraryState {
  const [state, setState] = useState<SoundLibraryState>({ kind: 'loading' })
  useEffect(() => {
    let alive = true
    loadLibraryManifest('sounds')
      .then((m) => alive && setState({ kind: 'ready', items: m.items }))
      .catch((err: unknown) => {
        if (!alive) return
        const e = err as { message?: string; code?: string }
        setState({ kind: 'error', message: e.message || 'Library unavailable.', code: e.code || 'ERROR' })
      })
    return () => {
      alive = false
    }
  }, [])
  return state
}
