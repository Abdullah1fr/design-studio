'use client'

// ─────────────────────────────────────────────────────────────
// Code-split side panels.
//
// Every panel used to be bundled into the editor's first download, including
// the whole template library (hundreds of templates). Now the editor opens
// with only the shell; a panel's code (and its data) is fetched the first time
// it is opened — and PRE-fetched when the pointer/finger reaches its rail
// button, so by the time you tap it the chunk is usually already there.
// ─────────────────────────────────────────────────────────────

import dynamic from 'next/dynamic'
import type { ComponentType } from 'react'
import type { PanelId } from '@/store/editor-store'

function PanelSkeleton() {
  return (
    <div className="flex h-full flex-col bg-[#16181D] p-4" aria-busy="true" aria-label="Loading panel">
      <div className="cv-skeleton h-5 w-28 rounded-md" />
      <div className="cv-skeleton mt-4 h-10 w-full rounded-xl" />
      <div className="mt-4 grid grid-cols-2 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="cv-skeleton aspect-[4/5] w-full rounded-lg" />
        ))}
      </div>
    </div>
  )
}

type Loader = () => Promise<ComponentType>

const loaders: Partial<Record<Exclude<PanelId, null>, Loader>> = {
  templates: () => import('./TemplatesPanel').then((m) => m.TemplatesPanel),
  elements: () => import('./ElementsPanel').then((m) => m.ElementsPanel),
  text: () => import('./TextPanel').then((m) => m.TextPanel),
  uploads: () => import('./UploadsPanel').then((m) => m.UploadsPanel),
  photos: () => import('./PhotosPanel').then((m) => m.PhotosPanel),
  videos: () => import('./VideosPanel').then((m) => m.VideosPanel),
  audio: () => import('./AudioPanel').then((m) => m.AudioPanel),
  brand: () => import('./BrandPanel').then((m) => m.BrandPanel),
  tools: () => import('./ToolsPanel').then((m) => m.ToolsPanel),
  projects: () => import('./ProjectsPanel').then((m) => m.ProjectsPanel),
  apps: () => import('./AppsPanel').then((m) => m.AppsPanel),
  background: () => import('./BackgroundPanel').then((m) => m.BackgroundPanel),
  layers: () => import('./LayersPanel').then((m) => m.LayersPanel),
}

// NOTE: next/dynamic needs its options as an object LITERAL written inline (a shared `opts` variable breaks the Turbopack build).
export const TemplatesPanel = dynamic(() => import('./TemplatesPanel').then((m) => m.TemplatesPanel), { loading: PanelSkeleton })
export const ElementsPanel = dynamic(() => import('./ElementsPanel').then((m) => m.ElementsPanel), { loading: PanelSkeleton })
export const TextPanel = dynamic(() => import('./TextPanel').then((m) => m.TextPanel), { loading: PanelSkeleton })
export const UploadsPanel = dynamic(() => import('./UploadsPanel').then((m) => m.UploadsPanel), { loading: PanelSkeleton })
export const PhotosPanel = dynamic(() => import('./PhotosPanel').then((m) => m.PhotosPanel), { loading: PanelSkeleton })
export const VideosPanel = dynamic(() => import('./VideosPanel').then((m) => m.VideosPanel), { loading: PanelSkeleton })
export const AudioPanel = dynamic(() => import('./AudioPanel').then((m) => m.AudioPanel), { loading: PanelSkeleton })
export const BrandPanel = dynamic(() => import('./BrandPanel').then((m) => m.BrandPanel), { loading: PanelSkeleton })
export const ToolsPanel = dynamic(() => import('./ToolsPanel').then((m) => m.ToolsPanel), { loading: PanelSkeleton })
export const ProjectsPanel = dynamic(() => import('./ProjectsPanel').then((m) => m.ProjectsPanel), { loading: PanelSkeleton })
export const AppsPanel = dynamic(() => import('./AppsPanel').then((m) => m.AppsPanel), { loading: PanelSkeleton })
export const BackgroundPanel = dynamic(() => import('./BackgroundPanel').then((m) => m.BackgroundPanel), { loading: PanelSkeleton })
export const LayersPanel = dynamic(() => import('./LayersPanel').then((m) => m.LayersPanel), { loading: PanelSkeleton })

/** start downloading a panel's chunk (idempotent — the bundler caches the promise) */
export function preloadPanel(id: PanelId): void {
  if (!id) return
  void loaders[id]?.().catch(() => { /* offline — the panel retries when opened */ })
}
