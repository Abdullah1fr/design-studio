'use client'

import { Loader2, Pause, Play } from 'lucide-react'
import type { LibraryEntry } from '@/lib/library/client'
import type { LibraryPlayer } from '@/hooks/use-library-player'
import { cn } from '@/lib/utils'

/** round play / pause / loading button, shared by every sound list */
export function PlayButton({ entry, player, className }: { entry: LibraryEntry; player: LibraryPlayer; className?: string }) {
  const isPlaying = player.playing === entry.id
  const isLoading = player.loadingId === entry.id
  return (
    <button
      onClick={() => player.toggle(entry)}
      title={isPlaying ? `Stop ${entry.name}` : `Play ${entry.name}`}
      aria-label={isPlaying ? `Stop ${entry.name}` : `Play ${entry.name}`}
      className={cn(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors',
        isPlaying ? 'bg-[#7630D7] text-white' : 'bg-white/5 text-white/70 hover:bg-[#7630D7]/40 hover:text-white',
        className,
      )}
    >
      {isLoading ? <Loader2 size={14} className="animate-spin" /> : isPlaying ? <Pause size={13} /> : <Play size={13} className="ml-0.5" />}
    </button>
  )
}

export function formatSeconds(s: number): string {
  if (s < 10) return `${s.toFixed(s < 1 ? 2 : 1)}s`
  if (s < 60) return `${Math.round(s)}s`
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
}
