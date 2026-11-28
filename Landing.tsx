'use client'

import { ThemeToggle } from '@/components/ThemeToggle'
import { Reveal } from '@/components/ui/reveal'
import { FONTS } from '@/lib/fonts/catalog'
import { useState } from 'react'
import { LazyPreview } from '@/components/template-lazy'
import { AuthDialog } from '@/components/auth/AuthDialog'
import { TEMPLATES, type TemplateDef } from '@/lib/templates'
import { TEMPLATE_CATEGORIES } from '@/lib/types'
import {
  ArrowRight,
  Shapes,
  Type,
  Image as ImageIcon,
  Download,
  Smartphone,
  Layers,
  Sparkles,
  Palette,
  Undo2,
  Presentation,
  Heart,
} from 'lucide-react'
import { useAppStore } from '@/store/app-store'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth/client'

// ── Real templates (no placeholder blocks — everything shown is a real design) ──

const firstOf = (category: string, pred: (t: TemplateDef) => boolean = () => true) =>
  TEMPLATES.find((t) => t.category === category && pred(t)) ?? TEMPLATES.find((t) => t.category === category)

/** A real template thumbnail that keeps its own aspect ratio inside a fixed box. */
function TemplateThumb({ t, className }: { t: TemplateDef; className?: string }) {
  const wide = t.width >= t.height
  return (
    <div className={`flex items-center justify-center overflow-hidden ${className ?? ''}`}>
      <div
        className={`${wide ? 'w-full' : 'h-full'} overflow-hidden rounded-md shadow-md shadow-black/30`}
        style={{ aspectRatio: `${t.width} / ${t.height}` }}
      >
        <LazyPreview page={t.pages[0]} width={t.width} height={t.height} />
      </div>
    </div>
  )
}

function EditorMockup() {
  const hero = firstOf('social', (t) => t.width === t.height)
  const side = [firstOf('presentation'), firstOf('thumbnail'), firstOf('print')].filter((t): t is TemplateDef => !!t)
  return (
    <div className="relative w-full aspect-[16/10] rounded-2xl border border-white/10 bg-[#16181D] shadow-2xl shadow-black/50 overflow-hidden">
      <div className="flex h-full">
        {/* tool rail */}
        <div className="w-12 bg-[#17181D] flex flex-col items-center pt-3 gap-3">
          {[Presentation, Shapes, Type, ImageIcon, Layers].map((Icon, i) => (
            <div
              key={i}
              className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                i === 0 ? 'bg-[#26272E] text-white' : 'text-white/45'
              }`}
            >
              <Icon size={15} />
            </div>
          ))}
        </div>
        {/* template panel — real templates */}
        <div className="hidden sm:flex w-24 lg:w-32 bg-[#16181D] border-r border-white/10 p-2 flex-col gap-2 content-start overflow-hidden">
          {side.map((t) => (
            <TemplateThumb key={t.slug} t={t} className="w-full aspect-[4/3]" />
          ))}
        </div>
        {/* canvas workspace — a real design with selection handles */}
        <div className="flex-1 bg-[#0B0C10] flex items-center justify-center">
          {hero && (
            <div className="relative" style={{ height: '84%', aspectRatio: `${hero.width} / ${hero.height}` }}>
              <div className="absolute inset-0 overflow-hidden rounded-sm shadow-2xl shadow-black/60">
                <LazyPreview page={hero.pages[0]} width={hero.width} height={hero.height} />
              </div>
              <div className="absolute -inset-1 border-2 border-[#00C4CC]/90 rounded pointer-events-none">
                {['-top-1.5 -left-1.5', '-top-1.5 -right-1.5', '-bottom-1.5 -left-1.5', '-bottom-1.5 -right-1.5'].map((pos) => (
                  <span key={pos} className={`absolute ${pos} h-2.5 w-2.5 rounded-full bg-[#00C4CC] border-2 border-white`} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Feature cards ────────────────────────────────────────────

const FEATURES = [
  {
    icon: Shapes,
    title: 'Drag-and-drop editor',
    text: 'Shapes, lines, graphics, stickers and images — move, resize and rotate everything with buttery-smooth canvas rendering.',
  },
  {
    icon: Type,
    title: 'Beautiful typography',
    text: '369 hand-picked Google Fonts with on-demand loading, styles and pairings. Bold, italic, spacing, alignment and colors at your fingertips.',
  },
  {
    icon: Palette,
    title: 'Templates for everything',
    text: 'All 366 templates are free — Instagram posts, stories, pitch decks, posters, logos and thumbnails. Start from a template, make it yours.',
  },
  {
    icon: Layers,
    title: 'Layers & smart guides',
    text: 'Reorder layers, lock elements and snap things into perfect alignment with magenta smart guides.',
  },
  {
    icon: Undo2,
    title: 'Undo, redo & autosave',
    text: 'A full history stack with keyboard shortcuts, plus automatic saving so your work is never lost.',
  },
  {
    icon: Download,
    title: 'Export anywhere',
    text: 'Download crisp PNG and JPG files up to 3× resolution. Your designs, your files — no watermarks, ever.',
  },
  {
    icon: Smartphone,
    title: 'Works on every device',
    text: 'The same editor adapts from desktop workstations to tablets and phones with touch-native interactions.',
  },
  {
    icon: Heart,
    title: 'Free, really',
    text: 'No paywalls, no watermarks and no locked premium elements. Every template and every tool is yours to use.',
  },
]

const SHOWCASE: { label: string; t: TemplateDef }[] = TEMPLATE_CATEGORIES.flatMap((c) => {
  const t = firstOf(c.id)
  return t ? [{ label: c.label, t }] : []
})

export function Landing() {
  const goDashboard = useAppStore((s) => s.goDashboard)
  const { user, refresh: refreshAuth } = useAuth()
  const [authOpen, setAuthOpen] = useState(false)

  return (
    <div className="min-h-dvh flex flex-col bg-[#0F1015]">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0F1015]/80 backdrop-blur-lg">
        <nav className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Design Studio home">
            <Logo size={30} />
          </button>
          <div className="hidden md:flex items-center gap-1 text-sm font-medium text-muted-foreground">
            <a href="#features" className="px-3 py-2 rounded-lg hover:bg-white/10 hover:text-foreground transition">Features</a>
            <a href="#templates" className="px-3 py-2 rounded-lg hover:bg-white/10 hover:text-foreground transition">Templates</a>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user && (
              <span className="hidden sm:inline text-xs font-medium text-muted-foreground">
                @{user.username}
              </span>
            )}
            {!user && (
              <Button size="sm" variant="ghost" className="rounded-full px-4 hidden sm:inline-flex" onClick={() => setAuthOpen(true)}>
                Sign in
              </Button>
            )}
            <Button size="sm" className="btn-brand-gradient rounded-full px-4" onClick={goDashboard}>
              {user ? 'Back to your designs' : 'Start designing'}
            </Button>
          </div>
        </nav>
      </header>

      <main className="flex-1">
        {/* ── Hero ── */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-brand-gradient-soft" aria-hidden="true" />
          <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full blur-3xl opacity-20 bg-[#7D2AE8]" aria-hidden="true" />
          <div className="absolute -bottom-40 -left-32 h-96 w-96 rounded-full blur-3xl opacity-20 bg-[#00C4CC]" aria-hidden="true" />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 pt-16 pb-20 sm:pt-24 sm:pb-28 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#16181D] px-4 py-1.5 text-xs font-semibold text-[#B794F6] shadow-sm animate-fade-up">
              <Sparkles size={14} /> Free forever · No watermarks · No credit card
            </div>
            <h1 className="mt-6 text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight leading-[1.05] animate-fade-up delay-100">
              Design anything.
              <br />
              <span className="text-brand-gradient">Free for everyone.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg text-muted-foreground animate-fade-up delay-200">
              Design Studio is your creative workspace for social posts, presentations, posters, logos and more. Create, edit and export your designs in one place.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 animate-fade-up delay-300">
              <Button size="lg" className="btn-brand-gradient rounded-full px-8 text-base h-12 gap-2" onClick={goDashboard}>
                Start designing — it&apos;s free <ArrowRight size={18} />
              </Button>
            </div>
            <div className="mt-14 sm:mt-20 animate-fade-up delay-300">
              <EditorMockup />
            </div>
          </div>
        </section>

        {/* ── Stats strip ── */}
        <section className="border-y border-white/10 bg-white/[0.03]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
            {[
              ['100%', 'free'],
              [String(FONTS.length), 'fonts'],
              ['366', 'templates'],
              ['562+', 'icons'],
            ].map(([num, label]) => (
              <div key={label}>
                <div className="text-3xl sm:text-4xl font-extrabold text-brand-gradient">{num}</div>
                <div className="mt-1 text-sm text-muted-foreground">{label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Features ── */}
        <section id="features" className="mx-auto max-w-7xl px-4 sm:px-6 py-20 sm:py-28">
          <h2 className="text-center text-3xl sm:text-4xl font-extrabold tracking-tight">
            Everything you need to <span className="text-brand-gradient">create</span>
          </h2>
          <p className="mt-4 text-center text-muted-foreground max-w-2xl mx-auto">
            A full creative workspace with professional editing, templates, effects and export tools — built for your ideas.
          </p>
          <Reveal>
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="group rounded-2xl border border-white/10 bg-[#16181D] p-6 hover:shadow-lg hover:shadow-black/40 hover:border-[#00C4CC]/40 transition-all"
              >
                <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-brand-gradient-soft text-[#B794F6] group-hover:scale-105 transition-transform">
                  <f.icon size={20} />
                </div>
                <h3 className="mt-4 font-bold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.text}</p>
              </div>
            ))}
          </div>
          </Reveal>
        </section>

        {/* ── Templates ── */}
        <section id="templates" className="bg-white/[0.03] border-y border-white/10 py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="text-center">
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                Start from a <span className="text-brand-gradient">template</span>
              </h2>
              <p className="mt-4 text-muted-foreground max-w-2xl mx-auto">
                Sized and styled for every platform. Open one, tweak everything.
              </p>
            </div>
            <Reveal>
            <div className="mt-12 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {SHOWCASE.map(({ label, t }) => (
                <button
                  key={label}
                  onClick={goDashboard}
                  className="group text-left"
                  aria-label={`Open ${label} templates`}
                >
                  <div className="aspect-[4/5] rounded-xl border border-white/10 bg-[#0F1015] p-3 group-hover:border-[#7630D7]/50 group-hover:-translate-y-1 group-hover:shadow-xl group-hover:shadow-black/40 transition-all">
                    <TemplateThumb t={t} className="h-full w-full" />
                  </div>
                  <div className="mt-2 text-sm font-medium text-center group-hover:text-[#B794F6] transition-colors">
                    {label}
                  </div>
                </button>
              ))}
            </div>
            </Reveal>
            <div className="mt-10 text-center">
              <Button variant="outline" className="rounded-full px-6 gap-2" onClick={goDashboard}>
                Browse all templates <ArrowRight size={16} />
              </Button>
            </div>
          </div>
        </section>

      </main>

      {/* ── Footer ── */}
      <footer className="mt-auto border-t border-white/10 bg-[#0F1015]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo size={24} />
            <span className="text-sm text-muted-foreground">© 2026 Design Studio</span>
          </div>
          <div className="flex items-center gap-5 text-sm text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#templates" className="hover:text-foreground transition-colors">Templates</a>
          </div>
        </div>
        <div className="border-t border-white/5 py-3 text-center">
          <span className="text-[11px] text-muted-foreground/50">Built on Canvix · MIT License</span>
        </div>
      </footer>

      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} onAuthed={() => void refreshAuth()} />
    </div>
  )
}
