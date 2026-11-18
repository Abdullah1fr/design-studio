'use client'

import { Type, LayoutTemplate, Upload, Shapes } from 'lucide-react'
import { useEditorStore } from '@/store/editor-store'
import { addText } from './add-element'

/** First-run guidance: shown only while the current page has no elements.
 *  The wrapper ignores pointer events so the canvas stays fully usable. */
export function EmptyCanvasHint() {
  const empty = useEditorStore((s) => (s.pages[s.currentPage]?.elements.length ?? 1) === 0)
  const canEdit = useEditorStore((s) => s.editingMode === 'editing' && !s.readOnly && s.tool === 'select')
  const setPanel = useEditorStore((s) => s.setPanel)
  if (!empty || !canEdit) return null

  const actions = [
    { label: 'Add text', icon: Type, run: () => addText('heading') },
    { label: 'Templates', icon: LayoutTemplate, run: () => setPanel('templates') },
    { label: 'Elements', icon: Shapes, run: () => setPanel('elements') },
    { label: 'Upload', icon: Upload, run: () => setPanel('uploads') },
  ]

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4" aria-hidden={false}>
      <div className="cv-rise pointer-events-auto w-full max-w-[340px] rounded-2xl border border-white/10 bg-[#16181D]/95 px-5 py-5 text-center shadow-2xl shadow-black/50 backdrop-blur">
        <h2 className="text-[15px] font-bold text-white">Start your design</h2>
        <p className="mt-1 text-[12px] leading-relaxed text-white/55">
          Pick a starting point, or drag an image straight onto the page.
        </p>
        <div className="mt-4 grid grid-cols-4 gap-2">
          {actions.map((a) => (
            <button
              key={a.label}
              onClick={a.run}
              className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] py-3 text-white/80 transition-colors hover:border-[#7630D7]/60 hover:bg-[#7630D7]/15 hover:text-white"
            >
              <a.icon size={18} />
              <span className="text-[10px] font-medium leading-none">{a.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
