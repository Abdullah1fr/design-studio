// ─────────────────────────────────────────────────────────────
// Text effects — pure geometry shared by EVERY text renderer
// (flat, rich, list, curved) and the SVG export. No React / Konva.
// ─────────────────────────────────────────────────────────────

import type { TextElement } from './types'
import { withAlpha } from './types'

/** effects whose fill may be replaced by a gradient (they don't own the fill) */
export const GRADIENT_FRIENDLY = new Set(['none', 'shadow', 'lift', 'echo', 'splice'])
export const gradientAllowed = (effect: string | undefined): boolean => !effect || GRADIENT_FRIENDLY.has(effect)

/** lighten (+) / darken (−) a #rgb / #rrggbb colour; anything else is returned as-is */
export function shadeColor(color: string, amount: number): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())
  if (!m) return color
  const hex = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]
  const ch = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const out = ch.map((v) => Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount)))))
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('')
}

/** effect tuning helpers — every value is clamped so hostile / corrupt
 *  pastes can never produce NaN, huge blurs or thousands of layers */
function fxStrength(t: TextElement): number {
  const v = typeof t.effectStrength === 'number' && Number.isFinite(t.effectStrength) ? t.effectStrength : 50
  return Math.max(0, Math.min(100, v)) / 50 // 0..2, 1 = default
}
function fxVector(t: TextElement, defaultDeg: number, dist: number): { x: number; y: number } {
  const raw = typeof t.effectAngle === 'number' && Number.isFinite(t.effectAngle) ? t.effectAngle : defaultDeg
  const rad = (raw * Math.PI) / 180
  return { x: Math.cos(rad) * dist, y: Math.sin(rad) * dist }
}
function fxColor(t: TextElement, fallback: string): string {
  return typeof t.effectColor === 'string' && t.effectColor ? t.effectColor : fallback
}

export function textEffectProps(t: TextElement): Record<string, string | number> {
  const k = fxStrength(t)
  switch (t.effect) {
    case 'shadow': {
      const v = fxVector(t, 90, 5 * k)
      return { shadowColor: fxColor(t, withAlpha('#000000', 0.35)), shadowBlur: 14 * k, shadowOffsetX: v.x, shadowOffsetY: v.y }
    }
    case 'lift': {
      const v = fxVector(t, 90, 9 * k)
      return { shadowColor: fxColor(t, withAlpha('#000000', 0.55)), shadowBlur: 0, shadowOffsetX: v.x, shadowOffsetY: v.y }
    }
    case 'hollow':
      return { fill: 'transparent', stroke: fxColor(t, t.fill), strokeWidth: Math.max(1, t.fontSize * 0.05 * k), lineJoin: 'round' as unknown as string }
    case 'neon':
      return { shadowColor: fxColor(t, t.fill), shadowBlur: 30 * k, shadowOffsetX: 0, shadowOffsetY: 0 }
    case 'glow':
      return { shadowColor: fxColor(t, withAlpha(t.fill, 0.85)), shadowBlur: 12 * k, shadowOffsetX: 0, shadowOffsetY: 0 }
    case 'outline':
      return { stroke: fxColor(t, t.fill), strokeWidth: Math.max(1, t.fontSize * 0.045 * k), lineJoin: 'round' as unknown as string, fillAfterStrokeEnabled: true as unknown as number }
    case 'echo': {
      const v = fxVector(t, 45, Math.max(4, t.fontSize * 0.12) * k * 1.414)
      return { shadowColor: fxColor(t, withAlpha(t.fill, 0.45)), shadowBlur: 0, shadowOffsetX: v.x, shadowOffsetY: v.y }
    }
    case 'splice':
      return { shadowColor: withAlpha(t.fill, 0.5), shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: -Math.max(3, t.fontSize * 0.09) }
    default:
      return {}
  }
}

/** Multi-layer text effects (long shadow, retro, glitch, sticker): the same
 *  string is drawn several times, back layer first, the real fill on top.
 *  Layer count is capped (24) so a 100% long shadow stays smooth. */
export interface FxLayer {
  dx: number
  dy: number
  fill: string
  stroke?: string
  strokeWidth?: number
  shadow?: { color: string; blur: number; dx: number; dy: number }
}
export function multiLayerEffect(t: TextElement, size: number): FxLayer[] | null {
  const k = fxStrength(t)
  switch (t.effect) {
    case 'longshadow': {
      const len = size * 0.45 * k
      const steps = Math.max(1, Math.min(24, Math.ceil(len / 2)))
      const color = fxColor(t, '#1F2226')
      const layers: FxLayer[] = []
      for (let i = steps; i >= 1; i--) {
        const v = fxVector(t, 45, (len * i) / steps)
        layers.push({ dx: v.x, dy: v.y, fill: color })
      }
      return layers
    }
    case 'retro': {
      const d = Math.max(2, size * 0.05 * k)
      const a = fxVector(t, 45, d)
      const b = fxVector(t, 45, d * 2)
      return [
        { dx: b.x, dy: b.y, fill: '#1F2226' },
        { dx: a.x, dy: a.y, fill: fxColor(t, '#FF5C8A') },
      ]
    }
    case 'glitch': {
      const d = Math.max(2, size * 0.035 * k)
      return [
        { dx: -d, dy: 0, fill: withAlpha('#FF2D55', 0.85) },
        { dx: d, dy: 0, fill: withAlpha('#00E5FF', 0.85) },
      ]
    }
    case 'sticker': {
      const w = Math.max(2, size * 0.14 * k)
      const c = fxColor(t, '#FFFFFF')
      return [
        {
          dx: 0, dy: 0, fill: c, stroke: c, strokeWidth: w,
          shadow: { color: withAlpha('#000000', 0.35), blur: Math.max(4, size * 0.1), dx: 0, dy: Math.max(2, size * 0.04) },
        },
      ]
    }
    case 'extrude': {
      const len = Math.max(3, size * 0.14 * k)
      const steps = Math.max(1, Math.min(16, Math.ceil(len / 1.5)))
      const color = fxColor(t, shadeColor(t.fill, -0.45))
      const layers: FxLayer[] = []
      for (let i = steps; i >= 1; i--) {
        const v = fxVector(t, 60, (len * i) / steps)
        layers.push({ dx: v.x, dy: v.y, fill: color })
      }
      return layers
    }
    case 'pop': {
      const w = Math.max(2, size * 0.09 * k)
      const c = fxColor(t, '#1F2226')
      const v = fxVector(t, 45, Math.max(3, size * 0.08 * k))
      return [
        { dx: v.x, dy: v.y, fill: c, stroke: c, strokeWidth: w },
        { dx: 0, dy: 0, fill: c, stroke: c, strokeWidth: w },
      ]
    }
    case 'emboss': {
      const d = Math.max(1, size * 0.025 * k)
      const hi = fxVector(t, 225, d)
      const lo = fxVector(t, 45, d)
      return [
        { dx: lo.x, dy: lo.y, fill: withAlpha('#000000', 0.5) },
        { dx: hi.x, dy: hi.y, fill: withAlpha('#FFFFFF', 0.85) },
      ]
    }
    case 'double': {
      const w = Math.max(2, size * 0.07 * k)
      return [
        { dx: 0, dy: 0, fill: fxColor(t, '#FF5C8A'), stroke: fxColor(t, '#FF5C8A'), strokeWidth: w * 2.4 },
        { dx: 0, dy: 0, fill: '#FFFFFF', stroke: '#FFFFFF', strokeWidth: w * 1.2 },
      ]
    }
    default:
      return null
  }
}

