'use client'

import { useEffect, useState } from 'react'
import { LogIn, LogOut, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getIdentity, setDisplayName } from '@/lib/collab/identity'
import { toast } from '@/hooks/use-toast'
import { Block, Card, StatusPill } from './ui'

export interface SettingsUser { username: string; admin?: boolean }

export function AccountSettings({ user, onSignIn, onSignOut }: { user: SettingsUser | null; onSignIn: () => void; onSignOut: () => void }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState('#7630D7')
  useEffect(() => { const id = getIdentity(); setName(id.name); setColor(id.color) }, [])
  const save = () => {
    const saved = setDisplayName(name)
    setName(saved.name)
    toast({ title: 'Display name saved', description: 'Collaborators see it the next time you open a design.' })
  }
  return (
    <div className="space-y-5">
      <Card>
        <Block className="flex items-center gap-4">
          <span className="h-14 w-14 rounded-full bg-gradient-to-br from-[#02C0CC] to-[#7630D7] text-white text-[17px] font-extrabold flex items-center justify-center shrink-0 shadow-lg shadow-[#7630D7]/20">
            {user ? user.username.slice(0, 2).toUpperCase() : <User size={22} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[15px] font-semibold truncate">{user ? `@${user.username}` : 'Not signed in'}</span>
              {user?.admin && <StatusPill tone="idle">Admin</StatusPill>}
            </div>
            <p className="text-[12.5px] text-white/50 mt-0.5 leading-snug">
              {user ? 'Your designs are private to your account.' : 'Signing in is optional. It keeps your designs safe and available on every device.'}
            </p>
          </div>
        </Block>
        <Block>
          {user ? (
            <Button variant="outline" className="rounded-xl border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white gap-2 max-sm:w-full" onClick={onSignOut}>
              <LogOut size={14} /> Sign out
            </Button>
          ) : (
            <Button className="btn-cv rounded-xl gap-2 max-sm:w-full" onClick={onSignIn}><LogIn size={14} /> Sign in</Button>
          )}
        </Block>
      </Card>

      <Card title="Collaboration" description="How you appear to others when you edit or comment together.">
        <Block className="space-y-3">
          <label className="block text-[12px] font-medium text-white/60" htmlFor="ds-display-name">Display name</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="ds-display-name" value={name} maxLength={40}
              onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }}
              className="flex-1 min-w-0 h-10 rounded-xl border border-white/15 bg-black/20 px-3 text-[13px] outline-none focus:border-[#7630D7] focus:ring-2 focus:ring-[#7630D7]/25"
            />
            <Button className="btn-cv rounded-xl h-10 max-sm:w-full" onClick={save}>Save</Button>
          </div>
          <div className="flex items-center gap-2 text-[12px] text-white/50">
            Preview
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] pl-1.5 pr-2.5 py-1 text-[12px] text-white">
              <span className="h-3.5 w-3.5 rounded-full" style={{ background: color }} /> {name.trim() || 'Your name'}
            </span>
          </div>
        </Block>
      </Card>
    </div>
  )
}
