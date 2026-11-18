'use client'

import { useEffect, useRef } from 'react'
import {
  Copy,
  Scissors,
  ClipboardPaste,
  CopyPlus,
  Trash2,
  BringToFront,
  SendToBack,
  ArrowUpToLine,
  ArrowDownToLine,
  Group,
  Ungroup,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  SquareStack,
  FilePlus2,
  Palette,
  MousePointerClick,
  Crop,
  Ruler,
} from 'lucide-react'
import { useEditorStore } from '@/store/editor-store'
import { isGroup } from '@/lib/types'

export interface ContextMenuState {
  x: number
  y: number
  kind: 'element' | 'page'
}

interface Item {
  label: string
  icon: React.ComponentType<{ size?: number | string; className?: string }>
  kbd?: string
  danger?: boolean
  disabled?: boolean
  onSelect?: () => void
}

const Sep = () => <div className="cv-menu-sep" />

export function CanvasContextMenu({ state, onClose }: { state: ContextMenuState; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  // narrow subscriptions: only what the menu RENDERS from. Actions are read
  // from getState() at click time, so the menu no longer re-renders on every
  // store write (it used to subscribe to the whole store).
  const selectedIds = useEditorStore((st) => st.selectedIds)
  const pages = useEditorStore((st) => st.pages)
  const currentPage = useEditorStore((st) => st.currentPage)
  const manualGuides = useEditorStore((st) => st.manualGuides)
  const act = useEditorStore.getState

  useEffect(() => {
    const onDown = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onWheel = () => onClose()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('wheel', onWheel, { capture: true, passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('wheel', onWheel, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const canGroup = selectedIds.length >= 2
  // per-page guides (v0.3.2)
  const pageId = pages[currentPage]?.id
  const pageGuidesCount = manualGuides.filter((g) => g.pageId === pageId).length
  const canUngroup = pages[currentPage].elements.some(
    (el) => selectedIds.includes(el.id) && isGroup(el)
  )
  const hasLocked = pages[currentPage].elements.some(
    (el) => selectedIds.includes(el.id) && el.locked
  )
  const anyHidden = pages[currentPage].elements.some(
    (el) => selectedIds.includes(el.id) && !el.visible
  )

  // v0.3.1: crop entry applies to a single selected image
  const singleImage = selectedIds.length === 1
    ? pages[currentPage].elements.find((el) => el.id === selectedIds[0] && el.type === 'image')
    : undefined

  const elementItems: Item[] = [
    { label: 'Copy', icon: Copy, kbd: 'Ctrl+C', onSelect: () => act().copySelection() },
    { label: 'Cut', icon: Scissors, kbd: 'Ctrl+X', onSelect: () => { act().cutSelection() } },
    { label: 'Duplicate', icon: CopyPlus, kbd: 'Ctrl+D', onSelect: () => act().duplicateSelection() },
    ...(singleImage ? [{ label: 'Crop image', icon: Crop, onSelect: () => act().openCrop(singleImage.id) }] : []),
    Sep as unknown as Item,
    { label: 'Bring to front', icon: BringToFront, onSelect: () => selectedIds.forEach((id) => act().moveLayer(id, 'front')) },
    { label: 'Bring forward', icon: ArrowUpToLine, onSelect: () => selectedIds.forEach((id) => act().moveLayer(id, 'up')) },
    { label: 'Send backward', icon: ArrowDownToLine, onSelect: () => selectedIds.forEach((id) => act().moveLayer(id, 'down')) },
    { label: 'Send to back', icon: SendToBack, onSelect: () => selectedIds.forEach((id) => act().moveLayer(id, 'back')) },
    Sep as unknown as Item,
    { label: 'Group', icon: Group, kbd: 'Ctrl+G', disabled: !canGroup, onSelect: () => act().groupSelection() },
    { label: 'Ungroup', icon: Ungroup, kbd: 'Ctrl+Shift+G', disabled: !canUngroup, onSelect: () => act().ungroupSelection() },
    { label: hasLocked ? 'Unlock' : 'Lock', icon: hasLocked ? Unlock : Lock, kbd: 'Ctrl+L', onSelect: () => act().setLock(selectedIds, !hasLocked) },
    { label: anyHidden ? 'Show' : 'Hide', icon: anyHidden ? Eye : EyeOff, onSelect: () => act().setVisible(selectedIds, anyHidden) },
    Sep as unknown as Item,
    { label: 'Delete', icon: Trash2, kbd: 'DEL', danger: true, onSelect: () => act().deleteSelection() },
  ]

  const pageItems: Item[] = [
    { label: 'Paste', icon: ClipboardPaste, kbd: 'Ctrl+V', onSelect: () => act().pasteClipboard() },
    { label: 'Select all', icon: MousePointerClick, kbd: 'Ctrl+A', onSelect: () => act().setSelection(pages[currentPage].elements.filter((e) => !e.locked).map((e) => e.id)) },
    ...(pageGuidesCount > 0
      ? [{ label: `Clear guides (${pageGuidesCount})`, icon: Ruler, onSelect: () => act().clearManualGuides() }]
      : []),
    Sep as unknown as Item,
    { label: 'Add page', icon: FilePlus2, onSelect: () => act().addPage() },
    { label: 'Duplicate page', icon: SquareStack, onSelect: () => act().duplicatePage(currentPage) },
    { label: 'Page background', icon: Palette, onSelect: () => act().setPanel('background') },
    Sep as unknown as Item,
    { label: 'Delete page', icon: Trash2, kbd: 'DEL', danger: true, onSelect: () => act().deletePage(currentPage) },
  ]

  const items = state.kind === 'element' ? elementItems : pageItems

  // clamp the menu inside the viewport
  const style: React.CSSProperties = {
    left: Math.min(state.x, window.innerWidth - 250),
    top: Math.min(state.y, window.innerHeight - 420),
  }

  return (
    <div ref={ref} className="cv-menu" style={style} role="menu" aria-label="Context menu" onClick={(e) => e.stopPropagation()}>
      {items.map((item, i) =>
        'icon' in item && item.icon ? (
          <button
            key={i}
            role="menuitem"
            className={`cv-menu-item ${item.danger ? 'cv-menu-item-danger' : ''}`}
            disabled={item.disabled}
            onClick={() => {
              item.onSelect?.()
              onClose()
            }}
          >
            <item.icon size={15} className="shrink-0 opacity-70" />
            <span className="truncate">{item.label}</span>
            {item.kbd && <span className="cv-menu-kbd">{item.kbd}</span>}
          </button>
        ) : (
          <Sep key={`sep-${i}`} />
        )
      )}
    </div>
  )
}
