'use client'

/**
 * User preferences (Settings dialog). Stored per browser in localStorage.
 * Only settings that change real behaviour live here:
 *  - editor.autosave / autosaveDelay → the editor's autosave timer
 *  - editor.smartGuides              → element/edge snapping while dragging
 *  - editor.nudgeSmall / nudgeBig    → arrow-key move distance
 * Every read/write is guarded: blocked storage falls back to defaults.
 */

import { useSyncExternalStore } from 'react'

export const SETTINGS_KEY = 'ds-settings-v1'
const CHANGE_EVENT = 'ds-settings-change'

export interface AppSettings {
  editor: {
    /** snap to other elements / page edges / centers while dragging */
    smartGuides: boolean
    autosave: boolean
    /** seconds of idle time before an autosave */
    autosaveDelay: number
    /** arrow-key nudge distance (design px): plain / with Shift */
    nudgeSmall: number
    nudgeBig: number
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  editor: { smartGuides: true, autosave: true, autosaveDelay: 2, nudgeSmall: 1, nudgeBig: 10 },
}

export function normalizeSettings(raw: unknown): AppSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>
  const e = (r.editor && typeof r.editor === 'object' ? r.editor : {}) as Record<string, unknown>
  const d = DEFAULT_SETTINGS.editor
  const delay = typeof e.autosaveDelay === 'number' && Number.isFinite(e.autosaveDelay)
    ? Math.min(30, Math.max(1, Math.round(e.autosaveDelay))) : d.autosaveDelay
  const clampN = (v: unknown, def: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(200, Math.max(1, Math.round(v))) : def
  return {
    editor: {
      nudgeSmall: clampN(e.nudgeSmall, d.nudgeSmall),
      nudgeBig: clampN(e.nudgeBig, d.nudgeBig),
      smartGuides: typeof e.smartGuides === 'boolean' ? e.smartGuides : d.smartGuides,
      autosave: typeof e.autosave === 'boolean' ? e.autosave : d.autosave,
      autosaveDelay: delay,
    },
  }
}

let cache: AppSettings | null = null

export function getSettings(): AppSettings {
  if (cache) return cache
  if (typeof window === 'undefined') return DEFAULT_SETTINGS
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    cache = raw ? normalizeSettings(JSON.parse(raw)) : DEFAULT_SETTINGS
  } catch {
    cache = DEFAULT_SETTINGS
  }
  return cache
}

export function updateSettings(patch: { editor?: Partial<AppSettings['editor']> }) {
  const cur = getSettings()
  const next = normalizeSettings({ editor: { ...cur.editor, ...patch.editor } })
  cache = next
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch { /* storage blocked — stays in memory */ }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === SETTINGS_KEY) { cache = null; cb() } }
  window.addEventListener(CHANGE_EVENT, cb)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb)
    window.removeEventListener('storage', onStorage)
  }
}

/** React hook — re-renders when a setting changes (this tab or another). */
export function useSettings(): AppSettings {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULT_SETTINGS)
}
