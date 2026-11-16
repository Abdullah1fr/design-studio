'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { libraryFileUrl, type LibraryEntry } from '@/lib/library/client'
import { toast } from '@/hooks/use-toast'

/**
 * One shared audition player for every list in the Audio panel:
 * pressing play on a sound stops the previous one, pressing it again
 * stops it. Files stream through the same-origin library proxy.
 */
export function useLibraryPlayer() {
  const [playing, setPlaying] = useState<string | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const stop = useCallback(() => {
    audioRef.current?.pause()
    audioRef.current = null
    setPlaying(null)
    setLoadingId(null)
  }, [])

  const toggle = useCallback(
    (it: LibraryEntry) => {
      if (audioRef.current && (playing === it.id || loadingId === it.id)) {
        stop()
        return
      }
      audioRef.current?.pause()
      const a = new Audio(libraryFileUrl('sounds', it.file))
      audioRef.current = a
      setPlaying(null)
      setLoadingId(it.id)
      const mine = () => audioRef.current === a
      a.addEventListener('playing', () => {
        if (!mine()) return
        setLoadingId(null)
        setPlaying(it.id)
      })
      a.addEventListener('ended', () => {
        if (!mine()) return
        setPlaying(null)
        setLoadingId(null)
      })
      a.addEventListener('error', () => {
        if (!mine()) return
        setPlaying(null)
        setLoadingId(null)
        toast({ title: 'Could not play the sound', description: 'Check your connection and try again.' })
      })
      void a.play().catch(() => {
        if (!mine()) return
        setLoadingId(null)
        toast({ title: 'Could not play the sound' })
      })
    },
    [playing, loadingId, stop],
  )

  useEffect(
    () => () => {
      audioRef.current?.pause()
    },
    [],
  )

  return { playing, loadingId, toggle, stop }
}

export type LibraryPlayer = ReturnType<typeof useLibraryPlayer>
