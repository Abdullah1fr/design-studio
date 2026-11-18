'use client'

import { createGroupElement, createShapeElement, type AudioElement, type ElementAction } from '@/lib/types'
import { useEditorStore, currentPageData } from '@/store/editor-store'
import { placement } from './add-element'

export type PlayButtonStyle = 'circle' | 'rounded' | 'ring'

/** triangle pointing right, drawn in the 0..100 box (same space as GRAPHICS) */
const PLAY_PATH = 'M 30 16 L 86 50 L 30 84 Z'

const STYLES: Record<PlayButtonStyle, { bg: Parameters<typeof createShapeElement>[1]; triangle: string }> = {
  circle: { bg: { fill: '#7630D7' }, triangle: '#FFFFFF' },
  rounded: { bg: { fill: '#1F2226', cornerRadius: 56 }, triangle: '#FFFFFF' },
  ring: { bg: { fill: '#FFFFFF', stroke: '#7630D7', strokeWidth: 10 }, triangle: '#7630D7' },
}

/**
 * Adds a ready-made play button (shape + play triangle, grouped) to the
 * current page. If the page already has a sound, the button is wired to it —
 * otherwise the user picks one from the toolbar's "Action" menu.
 */
export function addPlayButton(style: PlayButtonStyle = 'circle') {
  const store = useEditorStore.getState()
  const page = currentPageData(store)
  const size = 220
  const { x, y } = placement(size, size, page.elements.length)
  const def = STYLES[style]

  const bg =
    style === 'rounded'
      ? createShapeElement('rect', { x, y, width: size, height: size, ...def.bg })
      : createShapeElement('ellipse', { x, y, width: size, height: size, ...def.bg })

  const tri = size * 0.46
  const triangle = createShapeElement('path', {
    x: x + (size - tri) / 2 - tri * 0.04, // optical centring: a triangle's centre of mass sits left of its box centre
    y: y + (size - tri) / 2,
    width: tri,
    height: tri,
    pathData: PLAY_PATH,
    fill: def.triangle,
  })

  const sound = page.elements.find((e): e is AudioElement => e.type === 'audio')
  const action: ElementAction | undefined = sound
    ? { kind: 'sound', src: sound.src, name: sound.name, volume: 1 }
    : undefined

  const group = createGroupElement([bg, triangle])
  store.addElement({ ...group, name: 'Play button', ...(action ? { action } : {}) })
}
