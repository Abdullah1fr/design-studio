'use client'

import { useState } from 'react'
import { useAuth } from '@/lib/auth/client'
import { AuthDialog } from '@/components/auth/AuthDialog'
import { SettingsDialog, type SectionId } from './SettingsDialog'

/** Settings + sign-in for screens that have no auth state of their own (the editor). */
export function SettingsHost({
  open, onOpenChange, initialSection,
}: { open: boolean; onOpenChange: (o: boolean) => void; initialSection?: SectionId }) {
  const { user, logout, refresh } = useAuth()
  const [authOpen, setAuthOpen] = useState(false)
  return (
    <>
      <SettingsDialog
        open={open}
        onOpenChange={onOpenChange}
        initialSection={initialSection}
        user={user}
        onSignIn={() => setAuthOpen(true)}
        onSignOut={() => void logout().then(() => refresh())}
      />
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} initialMode="login" onAuthed={() => void refresh()} />
    </>
  )
}
