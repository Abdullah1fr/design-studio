'use client'

import { Link2, Check, Copy, Eye, Info, Lock, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useEditorStore } from '@/store/editor-store'
import { designShareUrl } from '@/lib/design-url'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/use-toast'

/**
 * v0.22: Canva-style link sharing. The owner picks who the link works for:
 *   • Only me                           — private (the default for new designs)
 *   • Anyone with the link can view     — read-only
 *   • Anyone with the link can edit     — signed-in people (or everyone if the
 *                                         admin enabled anonymous editing)
 * The rules are enforced server-side for every route that takes a design id
 * (src/lib/auth/design-guard.ts) — this dialog only sets the mode.
 */

type ShareMode = 'private' | 'view' | 'edit'
interface ShareInfo { shareMode: ShareMode; owned: boolean; isOwner: boolean; signedIn: boolean }

const OPTIONS: Array<{ mode: ShareMode; icon: typeof Lock; title: string; hint: string }> = [
  { mode: 'private', icon: Lock, title: 'Only me', hint: 'Nobody else can open this design.' },
  { mode: 'view', icon: Eye, title: 'Anyone with the link can view', hint: 'They can open and copy it, but not change it.' },
  { mode: 'edit', icon: Pencil, title: 'Anyone with the link can edit', hint: 'People who sign in can change this design with you.' },
]

/** Canva-style Share dialog — access level + copy link. */
export function ShareDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const designId = useEditorStore((s) => s.designId)
  const designName = useEditorStore((s) => s.designName)
  const [copied, setCopied] = useState(false)

  // v0.11.4: canonical share URLs — /design/<id> (legacy /?design=<id> links keep working)
  const link = designId ? designShareUrl(designId) : ''

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      toast({ title: 'Share link copied to clipboard' })
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast({ title: 'Could not copy — select and copy manually', description: link })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[28px] bg-[#16181D] border-white/10 text-white sm:max-w-md">
        {open && designId && (
          <ShareBody designId={designId} designName={designName} link={link} copied={copied} onCopy={() => void copy()} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ShareBody({ designId, designName, link, copied, onCopy }: {
  designId: string
  designName: string
  link: string
  copied: boolean
  onCopy: () => void
}) {
  const [info, setInfo] = useState<ShareInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<ShareMode | null>(null)

  useEffect(() => {
    let alive = true
    fetch(`/api/designs/${designId}/share`)
      .then((r) => (r.ok ? (r.json() as Promise<ShareInfo>) : Promise.reject(new Error('load'))))
      .then((d) => { if (alive) setInfo(d) })
      .catch(() => { if (alive) setError('Could not load sharing settings.') })
    return () => { alive = false }
  }, [designId])

  const choose = async (mode: ShareMode) => {
    if (!info?.isOwner || mode === info.shareMode || saving) return
    const prev = info.shareMode
    setInfo({ ...info, shareMode: mode })
    setSaving(mode)
    try {
      const r = await fetch(`/api/designs/${designId}/share`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shareMode: mode }),
      })
      if (!r.ok) throw new Error('save')
    } catch {
      setInfo((cur) => (cur ? { ...cur, shareMode: prev } : cur))
      toast({ title: 'Could not change sharing', variant: 'destructive' })
    } finally {
      setSaving(null)
    }
  }

  const mode = info?.shareMode ?? 'private'
  const linkUseful = info ? (info.isOwner ? mode !== 'private' : true) : false

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg font-bold flex items-center gap-2">
          Share “{designName || 'Untitled design'}”
        </DialogTitle>
        <DialogDescription className="text-white/60">
          Choose who the link works for. Only you can change this.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3">
        {error && <p className="text-[12px] text-red-300/90">{error}</p>}
        {!info && !error && <p className="text-[12px] text-white/50">Loading…</p>}

        {info && info.isOwner && (
          <div role="radiogroup" aria-label="Who can open this link" className="space-y-1.5">
            {OPTIONS.map(({ mode: m, icon: Icon, title, hint }) => {
              const active = mode === m
              return (
                <button
                  key={m}
                  role="radio"
                  aria-checked={active}
                  onClick={() => void choose(m)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active ? 'border-[#7630D7] bg-[#7630D7]/15' : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                  }`}
                >
                  <Icon size={16} className={active ? 'text-[#B98CFF]' : 'text-white/50'} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-white/90">{title}</span>
                    <span className="block text-[11px] text-white/50">{hint}</span>
                  </span>
                  {active && <Check size={15} className="text-[#B98CFF] shrink-0" />}
                </button>
              )
            })}
            {mode === 'edit' && (
              <p className="text-[11px] text-white/45 px-1">
                Editors must sign in, unless the admin turned on anonymous editing.
              </p>
            )}
          </div>
        )}

        {info && !info.isOwner && !info.owned && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-[12px] text-amber-200/90">
            <Info size={14} className="shrink-0 mt-0.5" />
            <span>
              This design isn’t saved to an account yet, so it can’t be shared. {info.signedIn
                ? 'Open the dashboard and choose “Save to my account” on it.'
                : 'Sign in, then choose “Save to my account” on it in the dashboard.'}
            </span>
          </div>
        )}

        {info && !info.isOwner && info.owned && (
          <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[12px] text-white/65">
            <Eye size={14} className="shrink-0 mt-0.5" />
            <span>
              {mode === 'edit' && info.signedIn
                ? 'This design belongs to another account. You can edit it through the link.'
                : 'This design belongs to another account. You can view it; only its owner can change who has access.'}
            </span>
          </div>
        )}

        {info && (
          <div className={`flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 pl-3 pr-1.5 py-1.5 h-12 ${linkUseful ? '' : 'opacity-50'}`}>
            <Link2 size={16} className="text-white/50 shrink-0" />
            <input
              readOnly
              value={link}
              className="flex-1 min-w-0 bg-transparent outline-none text-[13px] text-white/80 truncate"
              aria-label="Share link"
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button className="btn-cv h-9 px-4 shrink-0 gap-1.5" onClick={onCopy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        )}
        {info?.isOwner && mode === 'private' && (
          <p className="text-[11px] text-white/45">This link only opens for you right now. Pick a sharing level above to let others in.</p>
        )}
      </div>
    </>
  )
}
