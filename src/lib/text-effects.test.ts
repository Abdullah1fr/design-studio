import { describe, it, expect } from 'vitest'
import { gradientAllowed, multiLayerEffect, shadeColor, textEffectProps } from './text-effects'
import { TEXT_EFFECTS, TEXT_EFFECT_CONTROLS, type TextElement } from './types'

const base = (over: Partial<TextElement> = {}): TextElement =>
  ({ id: 't', type: 'text', x: 0, y: 0, width: 400, height: 100, rotation: 0, opacity: 1, visible: true, locked: false,
     text: 'Hi', fontFamily: 'Inter', fontSize: 100, fill: '#7630d7', bold: false, italic: false, underline: false, strike: false,
     align: 'left', lineHeight: 1.2, letterSpacing: 0, ...over }) as unknown as TextElement

describe('text effects (shared geometry)', () => {
  it('every effect has a tuning-control entry', () => {
    for (const fx of TEXT_EFFECTS) expect(TEXT_EFFECT_CONTROLS[fx.id], fx.id).toBeDefined()
  })
  it('multi-layer effects return finite, capped layers for any strength', () => {
    for (const effect of ['longshadow', 'retro', 'glitch', 'sticker', 'extrude', 'pop', 'emboss', 'double'] as const) {
      for (const effectStrength of [0, 50, 100, 9999, NaN]) {
        const layers = multiLayerEffect(base({ effect, effectStrength }), 120)
        expect(layers, effect).not.toBeNull()
        expect(layers!.length).toBeLessThanOrEqual(24)
        for (const l of layers!) { expect(Number.isFinite(l.dx)).toBe(true); expect(Number.isFinite(l.dy)).toBe(true) }
      }
    }
  })
  it('single-pass effects have no layers', () => {
    expect(multiLayerEffect(base({ effect: 'neon' }), 100)).toBeNull()
    expect(textEffectProps(base({ effect: 'extrude' }))).toEqual({})
  })
  it('hollow keeps a transparent fill', () => {
    expect(textEffectProps(base({ effect: 'hollow' })).fill).toBe('transparent')
  })
  it('shadeColor + gradientAllowed', () => {
    expect(shadeColor('#ffffff', -0.5)).toBe('#808080')
    expect(shadeColor('rgba(1,2,3,0.5)', -0.5)).toBe('rgba(1,2,3,0.5)')
    expect(gradientAllowed('shadow')).toBe(true)
    expect(gradientAllowed('extrude')).toBe(false)
  })
})
