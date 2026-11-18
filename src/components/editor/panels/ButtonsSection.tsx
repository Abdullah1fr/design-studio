'use client'

import { addPlayButton, type PlayButtonStyle } from '../add-button'

const TILES: { style: PlayButtonStyle; label: string }[] = [
  { style: 'circle', label: 'Play · purple' },
  { style: 'rounded', label: 'Play · dark' },
  { style: 'ring', label: 'Play · light' },
]

function Mini({ style }: { style: PlayButtonStyle }) {
  const bg = style === 'circle' ? '#7630D7' : style === 'rounded' ? '#1F2226' : '#FFFFFF'
  const fg = style === 'ring' ? '#7630D7' : '#FFFFFF'
  return (
    <svg viewBox="0 0 100 100" className="h-12 w-12" aria-hidden="true">
      {style === 'rounded' ? (
        <rect x="6" y="6" width="88" height="88" rx="26" fill={bg} stroke="rgba(255,255,255,0.25)" strokeWidth="2" />
      ) : (
        <circle cx="50" cy="50" r="44" fill={bg} stroke={style === 'ring' ? '#7630D7' : 'transparent'} strokeWidth="5" />
      )}
      <path d="M 40 30 L 72 50 L 40 70 Z" fill={fg} />
    </svg>
  )
}

/** Elements → Buttons: click-to-play sound buttons. */
export function ButtonsSection() {
  return (
    <div>
      <p className="text-[11px] text-white/45 leading-relaxed mb-3">
        Add a button, then use <b>Action</b> in the top toolbar to pick the sound it plays (or a link it opens) when
        someone clicks it in Preview / Present. If the page already has a sound, the button is wired to it for you.
      </p>
      <div className="grid grid-cols-3 gap-2">
        {TILES.map((t) => (
          <button
            key={t.style}
            onClick={() => addPlayButton(t.style)}
            className="flex flex-col items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] py-2.5 hover:bg-white/[0.09]"
            aria-label={`Add ${t.label} button`}
          >
            <Mini style={t.style} />
            <span className="text-[10px] text-white/60">{t.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
