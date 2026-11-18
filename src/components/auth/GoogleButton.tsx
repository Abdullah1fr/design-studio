'use client'

// "Sign in with Google" button (v0.23) — Google Identity Services.
// Loads Google's script once, renders Google's own button, and hands the
// signed ID token to our server (/api/auth/google), which verifies it.
// Needs NEXT_PUBLIC_GOOGLE_CLIENT_ID; without it the parent hides this.

import { useEffect, useRef, useState } from 'react'
import { currentTheme } from '@/components/ThemeToggle'

export const GOOGLE_CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim()

interface GsiId {
  initialize: (cfg: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: string; auto_select?: boolean }) => void
  renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GsiId } }
  }
}

let scriptPromise: Promise<void> | null = null
function loadGsi(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (scriptPromise) return scriptPromise
  scriptPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => { scriptPromise = null; reject(new Error('gsi load failed')) }
    document.head.appendChild(s)
  })
  return scriptPromise
}

export function GoogleButton({ onAuthed, onError }: { onAuthed: (username: string) => void; onError: (msg: string) => void }) {
  const holder = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [busy, setBusy] = useState(false)
  // keep the latest callbacks without re-initialising Google's button
  const cb = useRef({ onAuthed, onError })
  useEffect(() => { cb.current = { onAuthed, onError } })

  useEffect(() => {
    let cancelled = false
    loadGsi()
      .then(() => {
        const gid = window.google?.accounts?.id
        if (cancelled || !gid || !holder.current) return
        gid.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: async (r) => {
            if (!r.credential) { cb.current.onError('Google sign-in was cancelled.'); return }
            setBusy(true)
            try {
              const res = await fetch('/api/auth/google', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ credential: r.credential }),
              })
              const data = (await res.json().catch(() => ({}))) as { user?: { username: string }; error?: string }
              if (!res.ok || !data.user) {
                cb.current.onError(typeof data.error === 'string' ? data.error : 'Google sign-in failed. Please try again.')
                return
              }
              cb.current.onAuthed(data.user.username)
            } catch {
              cb.current.onError('Network error — please try again.')
            } finally {
              setBusy(false)
            }
          },
        })
        const width = Math.min(340, Math.max(220, (holder.current.parentElement?.clientWidth ?? 340)))
        gid.renderButton(holder.current, {
          type: 'standard',
          theme: currentTheme() === 'light' ? 'outline' : 'filled_black',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          logo_alignment: 'left',
          width,
        })
        setState('ready')
      })
      .catch(() => { if (!cancelled) setState('failed') })
    return () => { cancelled = true }
  }, [])

  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={holder} className={state === 'ready' ? 'min-h-[44px] flex justify-center' : 'hidden'} aria-busy={busy} />
      {state === 'loading' && <div className="cv-skeleton h-11 w-full max-w-[340px] rounded-full" />}
      {state === 'failed' && (
        <p className="text-[12.5px] text-white/50 text-center">
          Couldn’t load Google sign-in (check your connection). You can use a username below instead.
        </p>
      )}
      {busy && <p className="text-[12.5px] text-white/50">Signing you in…</p>}
    </div>
  )
}
