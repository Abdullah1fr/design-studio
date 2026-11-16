'use client'

import { useMemo } from 'react'
import { Loader2, Plus } from 'lucide-react'
import { resolveTopPicks } from '@/lib/library/top-picks'
import type { LibraryEntry } from '@/lib/library/client'
import type { LibraryPlayer } from '@/hooks/use-library-player'
import { PlayButton, formatSeconds } from './library-ui'
import { cn } from '@/lib/utils'

/**
 * Top picks — the 20 most-used sounds, one tap away. Two columns,
 * play on the left, tap the name to add to the page.
 */
export function TopPicksSection({
  items,
  player,
  adding,
  onAdd,
}: {
  items: LibraryEntry[]
  player: LibraryPlayer
  adding: string | null
  onAdd: (e: LibraryEntry) => void
}) {
  const picks = useMemo(() => resolveTopPicks(items), [items])
  if (picks.length === 0) return null
  return (
    <section aria-label="Top picks">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-white/50">Top picks</h4>
        <span className="text-[10px] text-white/40">{picks.length} essentials · tap a name to add</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5" data-testid="top-picks-grid">
        {picks.map(({ entry, label }) => (
          <div
            key={entry.id}
            className={cn(
              'group flex items-center gap-2 rounded-xl border bg-white/[0.03] p-2 transition-colors hover:border-[#7630D7]/60',
              player.playing === entry.id ? 'border-[#7630D7]/70 bg-[#7630D7]/10' : 'border-white/10',
            )}
          >
            <PlayButton entry={entry} player={player} />
            <button
              onClick={() => onAdd(entry)}
              disabled={adding === entry.id}
              title={`Add "${label}" to the page`}
              className="flex min-w-0 flex-1 flex-col items-start text-left disabled:opacity-50"
            >
              <span className="w-full truncate text-[12px] font-medium text-white/90">{label}</span>
              <span className="w-full truncate text-[10px] text-white/40">{formatSeconds(entry.seconds)}</span>
            </button>
            {adding === entry.id ? (
              <Loader2 size={13} className="shrink-0 animate-spin text-white/50" />
            ) : (
              <Plus size={13} className="shrink-0 text-white/25 transition-colors group-hover:text-white/70" />
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
