'use client'

import { useCallback, useState } from 'react'
import { Check, Copy, Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

/** Shared building blocks of the Settings dialog (dark/light via the app's theme layer). */

export function Card({
  title, description, action, children, className,
}: { title?: string; description?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 border-b border-white/[0.07]">
          <div className="min-w-0">
            {title && <h3 className="text-[13.5px] font-semibold leading-tight">{title}</h3>}
            {description && <p className="text-[12px] text-white/50 mt-1 leading-snug">{description}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className="divide-y divide-white/[0.07]">{children}</div>
    </section>
  )
}

/** A setting: label + hint on one side, control on the other (stacks on phones). */
export function Row({ title, hint, children, className }: { title: string; hint?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('px-4 sm:px-5 py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6', className)}>
      <div className="min-w-0 sm:max-w-[60%]">
        <div className="text-[13px] font-medium">{title}</div>
        {hint && <div className="text-[12px] text-white/50 mt-0.5 leading-snug">{hint}</div>}
      </div>
      {children !== undefined && <div className="shrink-0 max-sm:w-full">{children}</div>}
    </div>
  )
}

/** Free-form block inside a Card (no label column). */
export function Block({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('px-4 sm:px-5 py-4', className)}>{children}</div>
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch" aria-checked={checked} aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-7 w-12 rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
        checked ? 'bg-gradient-to-r from-[#7630D7] to-[#8B5CF6]' : 'bg-white/15'
      )}
    >
      <span className={cn('absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow-md transition-transform duration-200', checked && 'translate-x-5')} />
    </button>
  )
}

export function Segmented<T extends string | number>({
  value, options, onChange, label, className,
}: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={cn('inline-flex max-w-full overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-0.5 cv-scroll-dark', className)}>
      {options.map((o) => (
        <button
          key={String(o.id)} role="tab" aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'h-8 px-3 rounded-[10px] text-[12.5px] font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]/70',
            value === o.id ? 'bg-[#7630D7] text-white shadow-sm' : 'text-white/60 hover:text-white'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Slider({ value, min, max, step = 1, onChange, unit, label }: {
  value: number; min: number; max: number; step?: number; onChange: (v: number) => void; unit: string; label: string
}) {
  return (
    <div className="flex items-center gap-3 sm:w-60">
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} className="cv-slider flex-1" />
      <span className="w-14 text-right text-[12.5px] font-medium tabular-nums text-white/75">{value}{unit}</span>
    </div>
  )
}

export function Stepper({ value, min, max, onChange, unit, label }: {
  value: number; min: number; max: number; onChange: (v: number) => void; unit?: string; label: string
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v))))
  const btn = 'h-9 w-9 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]/70'
  return (
    <div className="inline-flex items-center rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden" role="group" aria-label={label}>
      <button className={btn} aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(value - 1)}><Minus size={14} /></button>
      <span className="min-w-[4rem] text-center text-[13px] font-semibold tabular-nums">{value}{unit}</span>
      <button className={btn} aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => set(value + 1)}><Plus size={14} /></button>
    </div>
  )
}

export type Tone = 'good' | 'warn' | 'idle' | 'bad'
export function StatusPill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const styles: Record<Tone, string> = {
    good: 'bg-emerald-500/15 text-emerald-300',
    warn: 'bg-amber-500/15 text-amber-300',
    bad: 'bg-rose-500/15 text-rose-300',
    idle: 'bg-white/10 text-white/55',
  }
  const dot: Record<Tone, string> = { good: 'bg-emerald-400', warn: 'bg-amber-400', bad: 'bg-rose-400', idle: 'bg-white/40' }
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide', styles[tone])}>
      <span className={cn('h-1.5 w-1.5 rounded-full', dot[tone], tone === 'good' && 'animate-pulse')} /> {children}
    </span>
  )
}

export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = useCallback(async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800)
    } catch {
      toast({ title: 'Could not copy', description: 'Select the text and copy it manually.' })
    }
  }, [])
  return { copied, copy }
}

export function CopyButton({ id, text, label = 'Copy', copied, onCopy, className }: {
  id: string; text: string; label?: string; copied: string | null; onCopy: (id: string, text: string) => void; className?: string
}) {
  const done = copied === id
  return (
    <button
      onClick={() => onCopy(id, text)}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/10 px-2.5 h-8 text-[12px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]/70',
        done && 'text-emerald-300 border-emerald-400/30', className
      )}
    >
      {done ? <Check size={13} /> : <Copy size={13} />} {done ? 'Copied' : label}
    </button>
  )
}

export function Code({ children, className }: { children: React.ReactNode; className?: string }) {
  return <code className={cn('rounded-md bg-white/10 px-1.5 py-0.5 text-[11.5px] font-mono', className)}>{children}</code>
}

export function CodeBlock({ text, className }: { text: string; className?: string }) {
  return (
    <pre className={cn('rounded-xl bg-black/40 border border-white/10 px-3.5 py-3 text-[12px] leading-relaxed font-mono text-white/85 whitespace-pre-wrap break-all', className)}>{text}</pre>
  )
}
