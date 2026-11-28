'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Keyboard, Eye } from 'lucide-react'
import { useAppStore } from '@/store/app-store'
import { useEditorStore, type PanelId } from '@/store/editor-store'
import { readPastedElements, capturePastedImage, fileFromClipboard } from '@/lib/clipboard/system-clipboard'
import { TopBar } from './TopBar'
import { LeftRail } from './LeftRail'
import { ContextToolbar } from './PropertiesBar'
import { PageBar } from './PageBar'
import { ZoomControls } from './ZoomControls'
import { EmptyCanvasHint } from './EmptyCanvasHint'
import {
  TemplatesPanel, ElementsPanel, TextPanel, UploadsPanel, PhotosPanel, VideosPanel, AudioPanel,
  BrandPanel, ToolsPanel, ProjectsPanel, AppsPanel, BackgroundPanel, LayersPanel,
} from './panels/panel-loader'
import { captureThumbnail, canvasBridge } from './canvas/canvas-bridge'
import { isTypingTarget } from '@/lib/is-typing'
import { useIsMobile } from '@/hooks/use-mobile'
import { useCollab } from '@/hooks/use-collab'
import { useComments, markAllCommentsRead } from '@/hooks/use-comments'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import type { ImageElement, PageData } from '@/lib/types'
import { ensureDocumentFonts } from '@/lib/fonts/loader'
import { getSettings, useSettings } from '@/lib/settings'

const CanvasStage = dynamic(() => import('./canvas/CanvasStage'), { ssr: false })

// Heavy, rarely-open surfaces load only when first opened, so the editor's
// first load stays light (matters on slow networks).
const PreviewOverlay = dynamic(() => import('./PreviewOverlay').then((m) => m.PreviewOverlay), { ssr: false })
const PresenterOverlay = dynamic(() => import('./PresenterOverlay').then((m) => m.PresenterOverlay), { ssr: false })
const CropDialog = dynamic(() => import('./CropDialog').then((m) => m.CropDialog), { ssr: false })
const CommentsPanel = dynamic(() => import('./CommentsPanel').then((m) => m.CommentsPanel), { ssr: false })
const AnimatePanel = dynamic(() => import('./AnimatePanel').then((m) => m.AnimatePanel), { ssr: false })

// v0.13 (P4): hidden plugin service iframes — mounted only when the
// open design actually contains plugin elements and the install
// list says the plugin is enabled. Flag-off instances fetch once,
// get 503, and never download the frame chunk at all.
const PluginServiceLayer = dynamic(() => import('./apps/PluginServiceLayer').then((m) => m.PluginServiceLayer), { ssr: false })

const PANEL_TITLES: Record<Exclude<PanelId, null>, string> = {
  templates: 'Templates',
  elements: 'Elements',
  text: 'Text',
  brand: 'Brand',
  uploads: 'Uploads',
  photos: 'Photos',
  videos: 'Videos',
  audio: 'Audio',
  tools: 'Tools',
  projects: 'Projects',
  apps: 'Apps',
  background: 'Background',
  layers: 'Layers',
}

const SHORTCUTS: [string, string][] = [
  ['Ctrl + Z / Ctrl + Shift + Z', 'Undo / redo'],
  ['Ctrl + S', 'Save design'],
  ['Ctrl + Alt + S', 'Save a version snapshot'],
  ['Ctrl + D', 'Duplicate selection'],
  ['Ctrl + C / X / V', 'Copy / cut / paste elements'],
  ['Ctrl + G / Ctrl + Shift + G', 'Group / ungroup selection'],
  ['Ctrl + A', 'Select all elements'],
  ['Ctrl + L', 'Lock / unlock selection'],
  ['Ctrl + ] / [', 'Bring forward / send backward'],
  ['Shift + Ctrl + ] / [', 'Bring to front / send to back'],
  ['Delete / Backspace', 'Delete selection'],
  ['Arrows (+ Shift ×10)', 'Nudge selection'],
  ['+ / −', 'Zoom in / out'],
  ['Space + drag', 'Pan the canvas'],
  ['Drag on empty canvas', 'Marquee (box) select'],
  ['Double-click text', 'Edit text'],
  ['Double-click layer name', 'Rename layer'],
  ['V', 'Select tool'],
  ['Shift + R', 'Show / hide rulers'],
  ['Drag from a ruler', 'Pull out a guide line'],
  ['Escape', 'Deselect / close'],
  ['Ctrl + mouse wheel', 'Zoom at cursor'],
]

export default function Editor() {
  const pendingDesign = useAppStore((s) => s.pendingDesign)
  const goDashboard = useAppStore((s) => s.goDashboard)
  const loadDesign = useEditorStore((s) => s.loadDesign)
  const designId = useEditorStore((s) => s.designId)
  const readOnly = useEditorStore((s) => s.readOnly)
  const panel = useEditorStore((s) => s.panel)
  const setPanel = useEditorStore((s) => s.setPanel)
  const dirty = useEditorStore((s) => s.dirty)
  const saving = useEditorStore((s) => s.saving)
  const version = useEditorStore((s) => s.version)
  const isMobile = useIsMobile()
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const commentsOpen = useEditorStore((s) => s.commentsOpen)
  const animateOpen = useEditorStore((s) => s.animateOpen)
  const previewOpen = useEditorStore((s) => s.previewOpen)
  const presentOpen = useEditorStore((s) => s.presentOpen)
  const setAnimateOpen = useEditorStore((s) => s.setAnimateOpen)
  const toggleComments = useEditorStore((s) => s.toggleComments)

  // v0.3.1: image crop dialog (opened from the toolbar or context menu)
  const cropTargetId = useEditorStore((s) => s.cropTargetId)
  const closeCrop = useEditorStore((s) => s.closeCrop)
  const cropPages = useEditorStore((s) => s.pages)
  const cropPageIdx = useEditorStore((s) => s.currentPage)
  const cropElement = cropTargetId
    ? (cropPages[cropPageIdx]?.elements.find((e) => e.id === cropTargetId && e.type === 'image') as ImageElement | undefined)
    : undefined

  const loadedRef = useRef(false)

  // ── v0.5: real-time collaboration session for the open design ──
  useCollab()

  // ── v0.5: comments (live refresh) ──
  useComments()

  // ── load pending design (from dashboard) ───────────────────
  useEffect(() => {
    if (loadedRef.current) return
    loadedRef.current = true
    if (pendingDesign) {
      loadDesign(pendingDesign)
    } else if (!designId) {
      // no design to open → back home
      goDashboard()
    }
  }, [])

  // ── v0.17 (Wave 2): on-demand webfonts ─────────────────────
  // The catalog is 369 families but only the historic 63 preload with
  // first paint. Scan the open document (and any later mutation —
  // template applies, pastes) so every used family renders correctly.
  useEffect(() => {
    ensureDocumentFonts(cropPages)
  }, [cropPages])

  // ── autosave ───────────────────────────────────────────────
  // v0.9: view-only designs (owned by another account) never autosave —
  // the API would refuse with 403 anyway; skipping keeps the console
  // clean and the “saved” indicator honest.
  const persistOfflineDoc = useCallback(async () => {
    const state = useEditorStore.getState()
    if (!state.designId || state.readOnly) return
    try {
      const { putDoc } = await import('@/lib/collab/offline-store')
      const { getActiveCollabSession } = await import('@/hooks/use-collab')
      await putDoc({
        designId: state.designId,
        name: state.designName,
        width: state.width,
        height: state.height,
        pages: state.pages,
        baseUpdatedAt: state.baseUpdatedAt,
        seq: getActiveCollabSession()?.lastSeq ?? 0,
        savedAt: Date.now(),
      })
    } catch {
      /* IndexedDB unavailable — offline durability is best-effort */
    }
  }, [])

  // Autosave bookkeeping (refs: no re-renders).
  //  - thumbnails are expensive (canvas → PNG) so autosaves refresh one at most
  //    every THUMB_EVERY ms; an explicit Ctrl+S always refreshes it.
  //  - a failed save retries with backoff instead of waiting for the next edit.
  const lastThumbAtRef = useRef(0)
  const failuresRef = useRef(0)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const THUMB_EVERY = 30_000

  const save = useCallback(
    async (withThumbnail: boolean, force = false) => {
      const state0 = useEditorStore.getState()
      if (!state0.designId || state0.readOnly) return
      if (state0.saving) {
        // a save is in flight: come back right after it so edits made in the
        // meantime are never left unsent (the autosave timer used to just drop out)
        if (!retryTimerRef.current) {
          retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null
            if (useEditorStore.getState().dirty) void save(withThumbnail)
          }, 800)
        }
        return
      }
      state0.markSaving()
      try {
        let thumbnail: string | null = null
        if (withThumbnail && (force || Date.now() - lastThumbAtRef.current > THUMB_EVERY)) {
          thumbnail = (await canvasBridge.captureThumbnail?.()) ?? (await captureThumbnail().catch(() => null))
          if (thumbnail) lastThumbAtRef.current = Date.now()
        }
        // read the state AFTER the thumbnail await so the body is the freshest
        // snapshot, and remember its version to know if edits landed meanwhile
        const state = useEditorStore.getState()
        const sentVersion = state.version
        const res = await fetch(`/api/designs/${state.designId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: state.designName,
            pages: state.pages,
            baseUpdatedAt: state.baseUpdatedAt,
            ...(thumbnail ? { thumbnail } : {}),
          }),
        })
        if (!res.ok) throw new Error('save failed')
        const saved = (await res.json()) as {
          updatedAt?: string
          merged?: boolean
          pages?: PageData[]
        }
        // v0.10: the server merged our pages with concurrent edits — adopt
        // the merged result (applying through the merge gate is a no-op for
        // our own content and pulls in the kept remote parts)
        if (saved.merged && Array.isArray(saved.pages) && saved.pages.length) {
          useEditorStore.getState().applyRemoteOp({
            seq: 0,
            id: `save-merge-${Date.now()}`,
            designId: state.designId as string,
            actorId: 'server-merge',
            kind: 'pages:replace',
            payload: { pages: saved.pages },
            createdAt: new Date().toISOString(),
          })
        }
        useEditorStore.getState().setBaseUpdatedAt(saved.updatedAt ?? null)
        failuresRef.current = 0
        if (useEditorStore.getState().version === sentVersion) {
          useEditorStore.getState().markSaved()
        } else {
          // edited while saving: stay dirty and save again right away
          useEditorStore.setState({ saving: false })
          if (!retryTimerRef.current) {
            retryTimerRef.current = setTimeout(() => {
              retryTimerRef.current = null
              void save(true)
            }, 300)
          }
        }
      } catch (err) {
        console.error('Autosave failed', err)
        useEditorStore.setState({ saving: false })
        failuresRef.current += 1
        if (failuresRef.current === 3) {
          toast({ title: "Couldn't save yet — retrying", description: 'Your work is kept on this device meanwhile.' })
        }
        const delay = Math.min(30_000, 2_000 * 2 ** Math.min(failuresRef.current, 4))
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null
          if (useEditorStore.getState().dirty) void save(false)
        }, delay)
      }
      // v0.10: keep the offline mirror fresh whether the save landed or not
      void persistOfflineDoc()
    },
    [persistOfflineDoc]
  )

  // Leaving with unsaved work: warn (browser prompt) and flush as the tab is
  // hidden — before this, closing within ~1.6 s of an edit silently lost it.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const st = useEditorStore.getState()
      if (st.readOnly || !st.designId) return
      if (st.dirty || st.saving) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    const onHidden = () => {
      if (document.visibilityState !== 'hidden') return
      const st = useEditorStore.getState()
      if (st.designId && !st.readOnly && st.dirty && !st.saving) void save(false)
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('visibilitychange', onHidden)
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
    }
  }, [save])

  // debounced autosave on changes
  const { autosave, autosaveDelay } = useSettings().editor
  useEffect(() => {
    if (!dirty || !designId || !autosave) return
    const t = setTimeout(() => void save(true), autosaveDelay * 1000)
    return () => clearTimeout(t)
  }, [dirty, designId, version, save, autosave, autosaveDelay])

  // v0.10: offline mirror — persist the working document (debounced) on
  // every content mutation so a crash/reload/offline spell loses nothing
  useEffect(() => {
    if (!dirty || !designId) return
    const t = setTimeout(() => void persistOfflineDoc(), 700)
    return () => clearTimeout(t)
  }, [dirty, designId, version, persistOfflineDoc])

  // save when leaving the editor
  useEffect(() => {
    return () => {
      const state = useEditorStore.getState()
      if (state.designId && (state.dirty || state.saving)) void save(false)
    }
  }, [])

  // ── keyboard shortcuts ─────────────────────────────────────
  useEffect(() => {
    const isTyping = () => isTypingTarget()

    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const state = useEditorStore.getState()

      if (e.key === 'Escape') {
        state.clearSelection()
        return
      }
      if (isTyping()) return

      // Enter on a selected text starts typing in it (Canva parity)
      if (e.key === 'Enter' && !mod && !e.shiftKey && !e.altKey && !state.readOnly && state.editingMode === 'editing' && state.selectedIds.length === 1) {
        const el = state.pages[state.currentPage].elements.find((x) => x.id === state.selectedIds[0])
        if (el && el.type === 'text' && !el.locked) {
          e.preventDefault()
          state.requestTextEdit(el.id, false)
          return
        }
      }

      // v0.3.1: Shift+R toggles rulers & guides
      if (!mod && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        state.toggleRulers()
        return
      }
      // canva: V switches back to the select tool
      if (!mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v') {
        state.setTool('select')
        return
      }
      // v0.3.1: Ctrl+Alt+S saves a version snapshot
      if (mod && e.altKey && (e.code === 'KeyS' || e.key.toLowerCase() === 's')) {
        e.preventDefault()
        state.saveVersion()
        toast({ title: 'Version saved' })
        return
      }

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) state.redo()
        else state.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        state.redo()
        return
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void save(true, true)
        toast({ title: 'Design saved' })
        return
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        state.duplicateSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'c') {
        state.copySelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'x') {
        state.copySelection()
        state.deleteSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'v') {
        state.pasteClipboard()
        return
      }
      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault()
        if (e.shiftKey) state.ungroupSelection()
        else state.groupSelection()
        return
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        const els = state.pages[state.currentPage].elements.filter((el) => !el.locked)
        state.setSelection(els.map((el) => el.id))
        return
      }
      if (mod && e.key.toLowerCase() === 'l') {
        e.preventDefault()
        const hasLocked = state.pages[state.currentPage].elements.some((el) => state.selectedIds.includes(el.id) && el.locked)
        state.setLock(state.selectedIds, !hasLocked)
        return
      }
      if (mod && (e.key === ']' || e.key === '[')) {
        e.preventDefault()
        for (const id of state.selectedIds) state.moveLayer(id, e.key === ']' ? (e.shiftKey ? 'front' : 'up') : (e.shiftKey ? 'back' : 'down'))
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedIds.length) {
          e.preventDefault()
          state.deleteSelection()
        }
        return
      }
      // nudge
      if (e.key.startsWith('Arrow') && state.selectedIds.length) {
        e.preventDefault()
        const nudge = getSettings().editor
        const step = e.shiftKey ? nudge.nudgeBig : nudge.nudgeSmall
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        state.nudgeElements(state.selectedIds, dx, dy)
        return
      }
      if (e.key === '+' || e.key === '=') state.zoomIn()
      if (e.key === '-') state.zoomOut()
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save])

  // ── v0.14 (D2): the paste pipeline ─────────────────────────
  // ONE native handler (the keydown path can't read clipboardData):
  //   1. an OS image file (screenshots, "copy image") → image element
  //      through the uploads-library rail (D1), embed as fallback
  //   2. a Canvix envelope (custom MIME, or the text/plain fallback
  //      Firefox writes) → sanitized elements — cross-tab copy
  //   3. otherwise the internal clipboard (same-tab latency path)
  // Read-only designs never paste; typing surfaces keep their default.
  useEffect(() => {
    const isTyping = () => isTypingTarget()
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping()) return
      const state = useEditorStore.getState()
      if (state.readOnly) return
      const dt = e.clipboardData
      if (!dt) return

      // read EVERYTHING synchronously — the DataTransfer is neutered
      // the moment this handler returns (async continuations see '');
      // for files that means starting the byte read inside the handler
      const img = capturePastedImage(dt)
      const els = readPastedElements(dt)

      // 1. OS image → the media-store library rail (D1)
      if (img) {
        e.preventDefault()
        void (async () => {
          const file = await fileFromClipboard(img)
          const { uploadImageToLibrary, addImageFromFile, addImageFromSrc } = await import('@/components/editor/add-element')
          try {
            const { src, w, h } = await uploadImageToLibrary(file)
            addImageFromSrc(src, w, h)
          } catch {
            // library rail failed (quota/offline) → document embed
            await addImageFromFile(file).catch(() => undefined)
          }
        })()
        return
      }
      // 2. Canvix envelope (cross-tab / cross-window copy)
      if (els.length) {
        e.preventDefault()
        state.pasteElements(els)
        return
      }
      // 3. internal clipboard — the same-tab fast path
      if (state.hasInternalClipboard()) {
        e.preventDefault()
        state.pasteClipboard()
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  // ── drag & drop image files onto the canvas ───────────────
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }
    }
    const onDrop = async (e: DragEvent) => {
      const files = e.dataTransfer?.files
      if (!files?.length) return
      e.preventDefault()
      const images = Array.from(files).filter((f) => f.type.startsWith('image/'))
      if (!images.length) return
      const { addImageFromFile, fillFrameAt, readImageFile } = await import('./add-element')
      const { canvasBridge } = await import('./canvas/canvas-bridge')
      let ok = 0
      let filled = 0
      for (const file of images) {
        try {
          // v0.6: dropping over a frame fills the frame instead of adding an image
          const { src, w, h } = await readImageFile(file)
          const pageX = (e.clientX - canvasBridge.pan.x) / canvasBridge.zoom
          const pageY = (e.clientY - canvasBridge.pan.y) / canvasBridge.zoom
          if (fillFrameAt(pageX, pageY, src, w, h)) {
            filled += 1
            ok += 1
            continue
          }
          await addImageFromFile(file)
          ok += 1
        } catch { /* ignore */ }
      }
      if (filled) toast({ title: `Frame filled with ${filled} image${filled > 1 ? 's' : ''}` })
      else if (ok) toast({ title: `${ok} image${ok > 1 ? 's' : ''} added` })
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  // ── render panel ───────────────────────────────────────────
  const renderPanel = () => {
    switch (panel) {
      case 'templates': return <TemplatesPanel />
      case 'elements': return <ElementsPanel />
      case 'text': return <TextPanel />
      case 'uploads': return <UploadsPanel />
      case 'photos': return <PhotosPanel />
      case 'videos': return <VideosPanel />
      case 'audio': return <AudioPanel />
      case 'brand': return <BrandPanel />
      case 'tools': return <ToolsPanel />
      case 'projects': return <ProjectsPanel />
      case 'apps': return <AppsPanel />
      case 'background': return <BackgroundPanel />
      case 'layers': return <LayersPanel />
      default: return null
    }
  }

  const hasPanel = panel !== null

  return (
    <div className="h-dvh w-full flex flex-col bg-[#0F1015] overflow-hidden">
      <TopBar onSave={() => save(true)} onShortcuts={() => setShortcutsOpen(true)} />
      {readOnly && (
        <div className="flex items-center justify-center gap-2 bg-[#3B2A00] border-b border-[#F59E0B]/25 px-4 py-1.5 text-[12px] text-[#FBBF24]" role="status">
          <Eye size={13} /> View-only — this design belongs to another account. Sign in as its owner to edit it.
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* desktop rail */}
        <div className="hidden md:flex">
          <LeftRail vertical />
        </div>

        {/* desktop: side panels (the canvas next to them resizes — that is expected on a wide screen) */}
        {!isMobile && (commentsOpen ? (
          <aside className="cv-panel-l w-[340px] bg-[#16181D] border-r border-white/[0.07] flex flex-col shrink-0">
            <ErrorBoundary inline label="comments panel"><CommentsPanel /></ErrorBoundary>
          </aside>
        ) : hasPanel && (
          <aside className="cv-panel-l w-[320px] bg-[#16181D] border-r border-white/[0.07] flex flex-col shrink-0">
            <div key={panel} className="cv-panel-body flex-1 min-h-0">
              <ErrorBoundary inline label="panel" resetKey={panel}>{renderPanel()}</ErrorBoundary>
            </div>
          </aside>
        ))}

        {/* canvas workspace */}
        <main
          className="flex-1 relative min-w-0 min-h-0"
          aria-label="Design canvas"
          onPointerDownCapture={() => {
            // phone: the sheet floats over the design — touching the design dismisses it
            if (isMobile && !commentsOpen && useEditorStore.getState().panel !== null) setPanel(null)
          }}
        >
          <CanvasStage />
          <EmptyCanvasHint />
          <PageBar />
          <ZoomControls />
          {/* plugin renderers for elements on the canvas (hidden iframes) */}
          <PluginServiceLayer />
        </main>

        {/* v0.5: Animate panel — canva-style right side panel */}
        {animateOpen && (
          <aside className="cv-panel-r w-[300px] bg-[#16181D] border-l border-white/[0.07] flex flex-col shrink-0 hidden md:flex">
            <AnimatePanel onClose={() => setAnimateOpen(false)} />
          </aside>
        )}
      </div>

      {/* mobile contextual action bar (canva mobile: bottom bar on selection) */}
      {isMobile && selectedIds.length > 0 && !hasPanel && !commentsOpen && (
        <div className="cv-bar-up fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40">
          <ContextToolbar variant="mobile" />
        </div>
      )}

      {/* mobile rail */}
      <div className="md:hidden border-t border-white/[0.07] bg-[#1D1F26] pb-[env(safe-area-inset-bottom)]">
        <LeftRail vertical={false} />
      </div>

      {/* phone: tool panels + comments as a bottom sheet over the design (the page underneath never moves) */}
      {isMobile && (
        <BottomSheet
          open={commentsOpen || hasPanel}
          title={commentsOpen ? 'Comments' : panel ? PANEL_TITLES[panel] : ''}
          onClose={() => (commentsOpen ? toggleComments() : setPanel(null))}
          bottomOffset="calc(3.5rem + env(safe-area-inset-bottom))"
          bottomOffsetPx={56}
          backdrop="none"
          scroll={false}
          zIndex={45}
        >
          <ErrorBoundary inline label="panel" resetKey={commentsOpen ? 'comments' : panel}>
            {commentsOpen ? <CommentsPanel /> : <div key={panel} className="cv-panel-body h-full">{renderPanel()}</div>}
          </ErrorBoundary>
        </BottomSheet>
      )}

      {/* save indicator (mobile) */}
      {isMobile && saving && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 text-xs bg-[#7630D7] text-white px-3 py-1 rounded-full">
          Saving…
        </div>
      )}

      {previewOpen && <PreviewOverlay />}
      {/* v0.18 (Wave 3): present with speaker notes */}
      {presentOpen && <PresenterOverlay />}

      {/* v0.3.1: image crop dialog */}
      {cropElement && (
        <CropDialog element={cropElement} open onOpenChange={(o) => { if (!o) closeCrop() }} />
      )}

      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent className="rounded-[28px] bg-[#16181D] border-white/10 text-white sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              <Keyboard size={18} className="text-[#02C0CC]" /> Keyboard shortcuts
            </DialogTitle>
          </DialogHeader>
          <div className="divide-y divide-white/[0.07]">
            {SHORTCUTS.map(([keys, label]) => (
              <div key={keys} className="flex items-center justify-between py-2">
                <span className="text-[13px] text-white/70">{label}</span>
                <kbd className="text-[11px] font-semibold bg-white/[0.08] border border-white/10 rounded-md px-2 py-1">{keys}</kbd>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
