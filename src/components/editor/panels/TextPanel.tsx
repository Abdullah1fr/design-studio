'use client'

import { useEffect } from 'react'
import { Heading1, Heading2, Type as TypeIcon, Plus, Sparkles, BookMarked } from 'lucide-react'
import { addText, addTextStyled, addFontPairing } from '../add-element'
import { ensureFontLoaded, ensureFontsLoaded } from '@/lib/fonts/loader'
import { FONT_STYLES } from '@/lib/editor-utils'
import { useEditorStore } from '@/store/editor-store'
import { PanelShell } from './panel-shell'
import type { TextElement } from '@/lib/types'

/** Ready-made decorated text styles (font + effect + colour in one click). */
const TEXT_STYLE_PRESETS: { id: string; label: string; sample: string; css: React.CSSProperties; props: Partial<TextElement> }[] = [
  { id: 'neon', label: 'Neon sign', sample: 'NEON', css: { fontFamily: 'Orbitron', fontWeight: 800, color: '#fff', textShadow: '0 0 6px #FF2D95, 0 0 16px #FF2D95' },
    props: { text: 'NEON', fontFamily: 'Orbitron', bold: true, fontSize: 130, fill: '#FFFFFF', effect: 'neon', effectColor: '#FF2D95', effectStrength: 70 } },
  { id: 'retro', label: 'Retro pop', sample: 'Retro', css: { fontFamily: 'Bungee', color: '#FFE066', textShadow: '2px 2px 0 #FF5C8A, 4px 4px 0 #1F2226' },
    props: { text: 'Retro', fontFamily: 'Bungee', fontSize: 140, fill: '#FFE066', effect: 'retro', effectColor: '#FF5C8A' } },
  { id: 'sticker', label: 'Sticker', sample: 'Sticker', css: { fontFamily: 'Lilita One', color: '#7630D7', WebkitTextStroke: '3px #fff' },
    props: { text: 'Sticker', fontFamily: 'Lilita One', fontSize: 140, fill: '#7630D7', effect: 'sticker', effectColor: '#FFFFFF' } },
  { id: 'long', label: 'Long shadow', sample: 'Flat', css: { fontFamily: 'Montserrat', fontWeight: 800, color: '#fff', textShadow: '1px 1px #00C4CC,2px 2px #00C4CC,3px 3px #00C4CC,4px 4px #00C4CC,5px 5px #00C4CC' },
    props: { text: 'Flat', fontFamily: 'Montserrat', bold: true, fontSize: 150, fill: '#FFFFFF', effect: 'longshadow', effectColor: '#00A3AA', effectStrength: 70 } },
  { id: 'glitch', label: 'Glitch', sample: 'GLITCH', css: { fontFamily: 'Orbitron', fontWeight: 800, color: '#fff', textShadow: '-2px 0 #FF2D55, 2px 0 #00E5FF' },
    props: { text: 'GLITCH', fontFamily: 'Orbitron', bold: true, fontSize: 130, fill: '#FFFFFF', effect: 'glitch', effectStrength: 55 } },
  { id: 'gold', label: 'Gold', sample: 'Luxury', css: { fontFamily: 'Playfair Display', fontWeight: 800, backgroundImage: 'linear-gradient(180deg,#FFE9A3,#C9922B)', WebkitBackgroundClip: 'text', color: 'transparent' },
    props: { text: 'Luxury', fontFamily: 'Playfair Display', bold: true, fontSize: 140, fill: '#E3B341', fillGradient: { type: 'linear', from: '#FFE9A3', to: '#B8801F', angle: 90 }, effect: 'shadow', effectStrength: 40 } },
  { id: 'sunset', label: 'Sunset', sample: 'Sunset', css: { fontFamily: 'Poppins', fontWeight: 800, backgroundImage: 'linear-gradient(90deg,#FF5C8A,#FFB347)', WebkitBackgroundClip: 'text', color: 'transparent' },
    props: { text: 'Sunset', fontFamily: 'Poppins', bold: true, fontSize: 140, fill: '#FF5C8A', fillGradient: { type: 'linear', from: '#FF5C8A', to: '#FFB347', angle: 0 } } },
  { id: 'outline', label: 'Outline', sample: 'Outline', css: { fontFamily: 'Montserrat', fontWeight: 800, color: 'transparent', WebkitTextStroke: '1px #fff' },
    props: { text: 'Outline', fontFamily: 'Montserrat', bold: true, fontSize: 140, fill: '#FFFFFF', effect: 'hollow', effectStrength: 60 } },
  { id: 'ar-gold', label: 'عربي ذهبي', sample: 'تصميم', css: { fontFamily: 'Reem Kufi', fontWeight: 700, backgroundImage: 'linear-gradient(180deg,#FFE9A3,#C9922B)', WebkitBackgroundClip: 'text', color: 'transparent' },
    props: { text: 'تصميم', fontFamily: 'Reem Kufi', bold: true, fontSize: 150, fill: '#E3B341', fillGradient: { type: 'linear', from: '#FFE9A3', to: '#B8801F', angle: 90 }, direction: 'rtl', effect: 'shadow', effectStrength: 40 } },
  { id: 'ar-neon', label: 'عربي نيون', sample: 'مرحبا', css: { fontFamily: 'Lalezar', color: '#fff', textShadow: '0 0 6px #00E5FF, 0 0 16px #00E5FF' },
    props: { text: 'مرحبا', fontFamily: 'Lalezar', fontSize: 150, fill: '#FFFFFF', direction: 'rtl', effect: 'neon', effectColor: '#00E5FF', effectStrength: 70 } },
  { id: 'ar-sticker', label: 'عربي ملصق', sample: 'أهلا', css: { fontFamily: 'Changa', fontWeight: 800, color: '#1F2226', WebkitTextStroke: '3px #fff' },
    props: { text: 'أهلا', fontFamily: 'Changa', bold: true, fontSize: 150, fill: '#1F2226', direction: 'rtl', effect: 'sticker', effectColor: '#FFE066' } },
  { id: 'ar-retro', label: 'عربي ريترو', sample: 'عرض', css: { fontFamily: 'El Messiri', fontWeight: 700, color: '#FFE066', textShadow: '2px 2px 0 #FF5C8A, 4px 4px 0 #1F2226' },
    props: { text: 'عرض', fontFamily: 'El Messiri', bold: true, fontSize: 150, fill: '#FFE066', direction: 'rtl', effect: 'retro', effectColor: '#FF5C8A' } },
  { id: 'extrude', label: '3D block', sample: 'BOLD', css: { fontFamily: 'Lilita One', color: '#FFE066', textShadow: '1px 1px 0 #8a6a00, 2px 2px 0 #8a6a00, 3px 3px 0 #8a6a00, 4px 5px 0 #8a6a00' },
    props: { text: 'BOLD', fontFamily: 'Lilita One', fontSize: 150, fill: '#FFE066', effect: 'extrude', effectStrength: 60 } },
  { id: 'pop', label: 'Comic pop', sample: 'POW!', css: { fontFamily: 'Bangers', color: '#FFE066', WebkitTextStroke: '2px #1F2226', textShadow: '3px 3px 0 #1F2226' },
    props: { text: 'POW!', fontFamily: 'Bangers', fontSize: 150, fill: '#FFE066', effect: 'pop', effectColor: '#1F2226', effectStrength: 55 } },
  { id: 'emboss', label: 'Embossed', sample: 'Relief', css: { fontFamily: 'Playfair Display', fontWeight: 800, color: '#C9C9D4', textShadow: '-1px -1px 0 rgba(255,255,255,0.9), 1px 1px 0 rgba(0,0,0,0.5)' },
    props: { text: 'Relief', fontFamily: 'Playfair Display', bold: true, fontSize: 150, fill: '#C9C9D4', effect: 'emboss', effectStrength: 60 } },
  { id: 'double', label: 'Double line', sample: 'Sale', css: { fontFamily: 'Lilita One', color: '#1F2226', WebkitTextStroke: '5px #FF5C8A', paintOrder: 'stroke fill' },
    props: { text: 'Sale', fontFamily: 'Lilita One', fontSize: 150, fill: '#1F2226', effect: 'double', effectColor: '#FF5C8A', effectStrength: 50 } },
  { id: 'flame', label: 'Flame', sample: 'HOT', css: { fontFamily: 'Anton', backgroundImage: 'linear-gradient(180deg,#FFE259,#FF4B2B)', WebkitBackgroundClip: 'text', color: 'transparent' },
    props: { text: 'HOT', fontFamily: 'Anton', fontSize: 160, fill: '#FF7A00', fillGradient: { type: 'linear', from: '#FFE259', to: '#FF3B1F', angle: 90 }, effect: 'shadow', effectColor: '#FF4B2B', effectStrength: 60, effectAngle: 90 } },
  { id: 'ice', label: 'Frost', sample: 'Cool', css: { fontFamily: 'Poppins', fontWeight: 800, backgroundImage: 'linear-gradient(180deg,#F2FCFF,#6FD3FF)', WebkitBackgroundClip: 'text', color: 'transparent' },
    props: { text: 'Cool', fontFamily: 'Poppins', bold: true, fontSize: 150, fill: '#9BE3FF', fillGradient: { type: 'linear', from: '#F2FCFF', to: '#5CC8FF', angle: 90 }, effect: 'shadow', effectColor: '#38BDF8', effectStrength: 70, effectAngle: 90 } },
  { id: 'ar-3d', label: 'عربي ثلاثي الأبعاد', sample: 'جديد', css: { fontFamily: 'Lalezar', color: '#FF5C8A', textShadow: '1px 1px 0 #7a1840, 2px 2px 0 #7a1840, 3px 3px 0 #7a1840, 4px 5px 0 #7a1840' },
    props: { text: 'جديد', fontFamily: 'Lalezar', fontSize: 160, fill: '#FF5C8A', direction: 'rtl', effect: 'extrude', effectStrength: 60 } },
  { id: 'ar-pop', label: 'عربي كوميك', sample: 'خصم', css: { fontFamily: 'Changa', fontWeight: 800, color: '#FFE066', WebkitTextStroke: '2px #1F2226', textShadow: '3px 3px 0 #1F2226' },
    props: { text: 'خصم', fontFamily: 'Changa', bold: true, fontSize: 160, fill: '#FFE066', direction: 'rtl', effect: 'pop', effectColor: '#1F2226', effectStrength: 55 } },
]

function PresetFontsLoader() {
  useEffect(() => {
    void ensureFontsLoaded(Array.from(new Set(TEXT_STYLE_PRESETS.map((p) => String(p.props.fontFamily)))))
  }, [])
  return null
}

export function TextPanel() {
  const brand = useEditorStore((s) => s.brand)

  return (
    <PanelShell title="Text" subtitle="Click to add — style it from the toolbar above the canvas.">
      {/* canva signature purple pill */}
      <button
        onClick={() => addText('body')}
        className="w-full h-11 rounded-full bg-[#7630D7] hover:bg-[#8B5CF6] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors mt-1 shadow-lg shadow-[#7630D7]/25"
        aria-label="Add a text box"
      >
        <Plus size={16} /> Add a text box
      </button>

      <div className="flex gap-2 mt-2">
        <button
          className="flex-1 h-10 rounded-xl border border-white/12 bg-white/[0.05] hover:bg-white/10 text-[12px] font-semibold flex items-center justify-center gap-1.5 text-white/85 transition-colors"
          onClick={() => addTextStyled({ text: 'Draft magic copy with Design Studio AI…', fontSize: 28, fontFamily: 'Poppins', width: 640 })}
          aria-label="Magic Write"
        >
          <Sparkles size={13} className="text-[#02C0CC]" /> Magic Write
        </button>
      </div>

      <div className="space-y-2 mt-5">
        <button
          onClick={() => addText('heading')}
          className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-4 hover:border-[#7630D7] hover:bg-[#7630D7]/10 transition-all flex items-center gap-3"
          aria-label="Add a heading"
        >
          <Heading1 size={20} className="text-white/50" />
          <span style={{ fontFamily: 'Montserrat', fontWeight: 800, fontSize: 26 }} className="leading-none text-white">Add a heading</span>
        </button>
        <button
          onClick={() => addText('subheading')}
          className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-4 hover:border-[#7630D7] hover:bg-[#7630D7]/10 transition-all flex items-center gap-3"
          aria-label="Add a subheading"
        >
          <Heading2 size={18} className="text-white/50" />
          <span style={{ fontFamily: 'Poppins', fontWeight: 700, fontSize: 19 }} className="leading-none text-white">Add a subheading</span>
        </button>
        <button
          onClick={() => addText('body')}
          className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-4 hover:border-[#7630D7] hover:bg-[#7630D7]/10 transition-all flex items-center gap-3"
          aria-label="Add body text"
        >
          <TypeIcon size={16} className="text-white/50" />
          <span style={{ fontFamily: 'Poppins', fontSize: 15 }} className="leading-none text-white/90">Add a little bit of body text</span>
        </button>
      </div>

      <h4 className="mt-6 mb-3 text-xs font-semibold text-white/50 uppercase tracking-wide">Text styles</h4>
      <div className="grid grid-cols-2 gap-2">
        {TEXT_STYLE_PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              ensureFontLoaded(String(p.props.fontFamily))
              addTextStyled({ width: 760, ...p.props })
            }}
            className="h-[72px] rounded-xl border border-white/10 bg-[#1b1b24] hover:border-[#7630D7] transition-all flex items-center justify-center overflow-hidden px-2"
            aria-label={`Add ${p.label} text`}
            title={p.label}
          >
            <span className="text-[26px] leading-none truncate" style={p.css}>{p.sample}</span>
          </button>
        ))}
      </div>
      {/* previews load their own fonts lazily on first view */}
      <PresetFontsLoader />

      <h4 className="mt-6 mb-3 text-xs font-semibold text-white/50 uppercase tracking-wide">Font combinations</h4>
      <div className="grid grid-cols-2 gap-3">
        {FONT_STYLES.map((style) => (
          <button
            key={style.id}
            onClick={() => {
              // load both families first so the canvas draws them in the right typeface
              ensureFontLoaded(style.heading.family)
              ensureFontLoaded(style.body.family)
              addFontPairing(
                {
                  text: style.name.replace(/&/g, 'and'),
                  fontFamily: style.heading.family,
                  bold: style.heading.weight >= 700,
                  fontSize: 72,
                  width: 700,
                },
                {
                  text: 'Pair it with a clean, readable body font.',
                  fontFamily: style.body.family,
                  bold: false,
                  fontSize: 30,
                  width: 620,
                },
              )
            }}
            className="rounded-xl border border-white/10 bg-white/[0.03] p-4 hover:border-[#7630D7] hover:bg-[#7630D7]/10 transition-all text-left"
            aria-label={`Add ${style.name} font pairing`}
          >
            <div
              style={{ fontFamily: style.heading.family, fontWeight: style.heading.weight, fontSize: 22, lineHeight: 1.15 }}
              className="truncate text-white"
            >
              {style.name.split(' ')[0]}
            </div>
            <div
              style={{ fontFamily: style.body.family, fontWeight: style.body.weight, fontSize: 13, lineHeight: 1.4 }}
              className="mt-1 text-white/55 truncate"
            >
              Body text sample
            </div>
          </button>
        ))}
      </div>

      {/* brand kit section — canva-style */}
      <div className="mt-6 rounded-xl border border-white/10 overflow-hidden">
        <div className="flex items-center gap-1.5 px-3 py-2.5 bg-white/[0.04]">
          <BookMarked size={13} className="text-white/60" />
          <span className="text-[11px] font-bold uppercase tracking-wide text-white/70">Brand Kit</span>
        </div>
        <div className="p-3 flex items-center gap-3">
          <span
            className="text-white truncate"
            style={{ fontFamily: brand.headingFont, fontWeight: 800, fontSize: 18 }}
          >
            {brand.headingFont}
          </span>
          <span className="text-white/40 text-[11px]">+ body font</span>
          <button
            className="ml-auto h-8 px-3 rounded-lg bg-white/10 hover:bg-[#7630D7] text-[11px] font-semibold text-white transition-colors shrink-0"
            onClick={() => {
              ensureFontLoaded(brand.headingFont)
              ensureFontLoaded(brand.bodyFont)
              addFontPairing(
                { text: 'Brand heading sample', fontFamily: brand.headingFont, bold: true, fontSize: 64, width: 700 },
                { text: 'And its matching brand body font.', fontFamily: brand.bodyFont, fontSize: 26, width: 620 },
              )
            }}
            aria-label="Add brand font pair"
          >
            Use
          </button>
        </div>
      </div>
    </PanelShell>
  )
}
