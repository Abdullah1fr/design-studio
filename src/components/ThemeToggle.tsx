'use client'

import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'

export type Theme = 'dark' | 'light'

/** Apply a theme to <html> (class "dark" | "light") and remember it. Safe if storage is blocked. */
export function applyTheme(theme: Theme) {
  const el = document.documentElement
  el.classList.remove('dark', 'light')
  el.classList.add(theme)
  el.style.colorScheme = theme
  try { localStorage.setItem('ds-theme', theme) } catch { /* private mode / blocked */ }
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'light' ? '#F4F5F9' : '#0F1015')
}

export function currentTheme(): Theme {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('light') ? 'light' : 'dark'
}

/** Sun/Moon button: switches between the dark and light themes. */
export function ThemeToggle({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const [theme, setTheme] = useState<Theme>('dark')
  useEffect(() => {
    setTheme(currentTheme())
    // keep several open toggles (and tabs) in sync
    const onChange = () => setTheme(currentTheme())
    window.addEventListener('ds-theme-change', onChange)
    window.addEventListener('storage', onChange)
    return () => {
      window.removeEventListener('ds-theme-change', onChange)
      window.removeEventListener('storage', onChange)
    }
  }, [])
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  const label = next === 'light' ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button
      type="button"
      className={cn('cv-theme-toggle', withLabel && 'w-auto px-3 gap-2 text-sm font-medium', className)}
      aria-label={label}
      title={label}
      data-testid="theme-toggle"
      onClick={() => {
        applyTheme(next)
        setTheme(next)
        window.dispatchEvent(new Event('ds-theme-change'))
      }}
    >
      {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
      {withLabel && <span>{next === 'light' ? 'Light mode' : 'Dark mode'}</span>}
    </button>
  )
}
