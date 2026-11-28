'use client'

import { useEffect, useState } from 'react'
import { Bot, ChevronLeft, ChevronRight, PencilRuler, Settings as SettingsIcon, User, X } from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { McpSettings } from './McpSettings'
import { EditorSettings } from './EditorSettings'
import { AccountSettings, type SettingsUser } from './AccountSettings'

export type SectionId = 'mcp' | 'editor' | 'account'

const SECTIONS: { id: SectionId; label: string; hint: string; title: string; description: string; icon: typeof User }[] = [
  { id: 'mcp', label: 'AI agents (MCP)', hint: 'Connect Claude, Cursor & more', title: 'AI agents (MCP)', description: 'Connect AI apps to Design Studio and manage what they can do.', icon: Bot },
  { id: 'editor', label: 'Editor', hint: 'Saving, keyboard, snapping', title: 'Editor', description: 'Preferences for the design editor on this device.', icon: PencilRuler },
  { id: 'account', label: 'Account', hint: 'Sign-in and your name', title: 'Account', description: 'Your account and how collaborators see you.', icon: User },
]

export function SettingsDialog({
  open, onOpenChange, initialSection = 'mcp', user, onSignIn, onSignOut,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  initialSection?: SectionId
  user: SettingsUser | null
  onSignIn: () => void
  onSignOut: () => void
}) {
  const [section, setSection] = useState<SectionId>(initialSection)
  // phones show either the section list or one section page (drill-down); desktop shows both
  const [pageOpen, setPageOpen] = useState(false)
  useEffect(() => { if (open) { setSection(initialSection); setPageOpen(false) } }, [open, initialSection])

  const current = SECTIONS.find((s) => s.id === section)!
  const choose = (id: SectionId) => { setSection(id); setPageOpen(true) }
  const closeBtn = (
    <DialogClose aria-label="Close settings" className="h-9 w-9 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]/70">
      <X size={18} />
    </DialogClose>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          'p-0 gap-0 overflow-hidden bg-[#16181D] border-white/10 text-white flex flex-row',
          'sm:max-w-4xl sm:h-[min(720px,88vh)] sm:rounded-[28px]',
          'max-sm:top-0 max-sm:left-0 max-sm:translate-x-0 max-sm:translate-y-0 max-sm:w-screen max-sm:max-w-none max-sm:h-dvh max-sm:rounded-none max-sm:border-0'
        )}
      >
        <DialogTitle className="sr-only">Settings</DialogTitle>
        <DialogDescription className="sr-only">Design Studio settings</DialogDescription>

        {/* section list */}
        <nav
          aria-label="Settings sections"
          className={cn('w-full sm:w-72 shrink-0 flex flex-col sm:border-r border-white/[0.07] bg-black/10', pageOpen && 'max-sm:hidden')}
        >
          <div className="flex items-center justify-between gap-3 px-5 h-16 shrink-0">
            <div className="flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-xl bg-white/[0.07] flex items-center justify-center"><SettingsIcon size={16} className="text-[#02C0CC]" /></span>
              <span className="text-[16px] font-semibold">Settings</span>
            </div>
            <span className="sm:hidden">{closeBtn}</span>
          </div>
          <ul className="px-3 pb-4 space-y-1 overflow-y-auto cv-scroll-dark">
            {SECTIONS.map((s) => {
              const active = section === s.id
              return (
                <li key={s.id}>
                  <button
                    onClick={() => choose(s.id)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'w-full flex items-center gap-3 rounded-xl px-3 py-3 sm:py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]/70',
                      active ? 'sm:bg-[#7630D7]/20 sm:text-white' : 'hover:bg-white/[0.06]'
                    )}
                  >
                    <span className={cn('h-9 w-9 shrink-0 rounded-xl flex items-center justify-center', active ? 'bg-gradient-to-br from-[#7630D7] to-[#02C0CC] text-white' : 'bg-white/[0.07] text-white/70')}>
                      <s.icon size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-medium leading-tight">{s.label}</span>
                      <span className="block text-[11.5px] text-white/45 leading-tight mt-0.5 truncate">{s.hint}</span>
                    </span>
                    <ChevronRight size={16} className="sm:hidden text-white/30" />
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* section page */}
        <div className={cn('flex-1 min-w-0 flex flex-col', !pageOpen && 'max-sm:hidden')}>
          <header className="flex items-center gap-3 px-4 sm:px-7 h-16 shrink-0 border-b border-white/[0.07]">
            <button
              onClick={() => setPageOpen(false)}
              aria-label="Back to settings"
              className="sm:hidden h-9 w-9 -ml-1.5 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10 outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]/70"
            >
              <ChevronLeft size={20} />
            </button>
            <span className="hidden sm:flex h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br from-[#7630D7] to-[#02C0CC] items-center justify-center text-white"><current.icon size={17} /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[16px] font-semibold leading-tight truncate">{current.title}</h2>
              <p className="hidden sm:block text-[12px] text-white/45 leading-tight mt-0.5 truncate">{current.description}</p>
            </div>
            {closeBtn}
          </header>
          <div className="flex-1 overflow-y-auto cv-scroll-dark px-4 sm:px-7 py-5 sm:py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="max-w-2xl mx-auto sm:mx-0">
              {section === 'mcp' && <McpSettings user={user} onSignIn={() => { onOpenChange(false); onSignIn() }} />}
              {section === 'editor' && <EditorSettings />}
              {section === 'account' && (
                <AccountSettings user={user} onSignIn={() => { onOpenChange(false); onSignIn() }} onSignOut={onSignOut} />
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
