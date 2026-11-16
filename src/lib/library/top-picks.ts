// ─────────────────────────────────────────────────────────────
// top-picks — the 20 sounds shown first in the Audio panel.
// Hand-picked from the sound catalogue (all CC0), ordered by how
// often a designer reaches for them: transitions, impacts, UI,
// camera, builds, notifications, foley. Ids are the catalogue ids;
// an id missing from the catalogue is skipped, never an error.
// ─────────────────────────────────────────────────────────────

import type { LibraryEntry } from './github-library'

export interface TopPick {
  id: string
  label: string
}

export const TOP_PICKS: readonly TopPick[] = [
  // transitions
  { id: 'lib-alfredmakes-whoosh-fast-1', label: 'Whoosh fast' },
  { id: 'lib-alfredmakes-whoosh-soft-1', label: 'Whoosh soft' },
  { id: 'lib-alfredmakes-whoosh-heavy-1', label: 'Whoosh heavy' },
  { id: 'lib-alfredmakes-whoosh-air-1', label: 'Whoosh air' },
  { id: 'lib-alfredmakes-whoosh-out-reverse-1', label: 'Whoosh reverse' },
  // impacts
  { id: 'lib-alfredmakes-hit-punch-1', label: 'Punch hit' },
  { id: 'lib-alfredmakes-thud-boom-1', label: 'Thud boom' },
  // interface
  { id: 'lib-alfredmakes-click-ui-1', label: 'Click' },
  { id: 'lib-alfredmakes-click-crisp-1', label: 'Click crisp' },
  { id: 'lib-alfredmakes-click-button-1', label: 'Button tap' },
  { id: 'lib-alfredmakes-pop-clean-1', label: 'Pop clean' },
  { id: 'lib-alfredmakes-pop-cartoon-1', label: 'Pop cartoon' },
  // camera
  { id: 'lib-alfredmakes-shutter-camera-1', label: 'Camera shutter' },
  // builds
  { id: 'lib-alfredmakes-riser-cymbal-1', label: 'Riser cymbal' },
  { id: 'lib-alfredmakes-riser-noise-1', label: 'Riser noise' },
  // notifications
  { id: 'lib-alfredmakes-ding-chime-1', label: 'Chime' },
  { id: 'lib-alfredmakes-ding-bell-1', label: 'Bell' },
  { id: 'lib-alfredmakes-ding-notification-1', label: 'Notification' },
  // foley + magic
  { id: 'lib-alfredmakes-typing-keyboard-1', label: 'Keyboard typing' },
  { id: 'rpg-battle-magic1', label: 'Magic spell' },
]

export interface ResolvedPick {
  entry: LibraryEntry
  label: string
}

/** Match the pick list against the live catalogue, keeping pick order. */
export function resolveTopPicks(items: LibraryEntry[]): ResolvedPick[] {
  const byId = new Map(items.map((i) => [i.id, i]))
  const out: ResolvedPick[] = []
  for (const p of TOP_PICKS) {
    const entry = byId.get(p.id)
    if (entry) out.push({ entry, label: p.label })
  }
  return out
}
