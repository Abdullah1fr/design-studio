import { cn } from '@/lib/utils'

/**
 * Design Studio logo mark (the "D" with a pen nib) — transparent background.
 * Two variants: on the dark theme the navy parts turn light so the mark
 * stays visible; on the light theme the original navy is kept.
 */
export function LogoMark({ className, size = 36 }: { className?: string; size?: number }) {
  const res = size > 96 ? 512 : 192
  const common = {
    width: size,
    height: size,
    alt: '',
    'aria-hidden': true as const,
    draggable: false,
  }
  return (
    <span className={cn('inline-flex shrink-0 select-none', className)} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset */}
      <img src={`/brand/ds-mark-light-${res}.png`} {...common} className="block dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/brand/ds-mark-dark-${res}.png`} {...common} className="hidden dark:block" />
    </span>
  )
}

/** Mark + gradient wordmark (navbar, dialogs, footers) */
export function Logo({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <span className={cn('inline-flex items-center gap-2 select-none', className)}>
      <LogoMark size={size} />
      <span
        className="font-extrabold tracking-tight leading-none"
        style={{
          fontSize: size * 0.43,
          background: 'linear-gradient(120deg, #00C4CC 0%, #7D2AE8 55%, #FF5C8A 100%)',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }}
      >
        Design Studio
      </span>
    </span>
  )
}

/**
 * Full stacked logo (mark + DESIGN STUDIO). Picks the variant that fits the
 * active theme: white lettering on the dark theme, navy lettering on light.
 */
export function LogoFull({ className, width = 220 }: { className?: string; width?: number }) {
  const h = Math.round((width * 997) / 952)
  return (
    <span className={cn('inline-block select-none', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/ds-logo-full-dark.png"
        width={width}
        height={h}
        alt="Design Studio"
        draggable={false}
        className="hidden dark:block"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/ds-logo-full-light.png"
        width={width}
        height={h}
        alt="Design Studio"
        draggable={false}
        className="block dark:hidden"
      />
    </span>
  )
}
