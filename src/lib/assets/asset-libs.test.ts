// Unit tests for the file-based asset libraries (public/asset-libs). The
// pure helpers are tested directly; the shipped data is validated against
// the files on disk, so a broken import (missing svg, bad manifest, wrong
// license metadata) fails CI instead of showing up as a blank thumbnail.

import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  filterAssets,
  fitSize,
  assetFileUrl,
  type AssetItem,
  type AssetLibIndex,
  type AssetLibManifest,
} from './asset-libs'

const ROOT = join(process.cwd(), 'public', 'asset-libs')
const readJson = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T

const item = (over: Partial<AssetItem>): AssetItem => ({
  id: 'x',
  name: 'Doggie',
  category: 'characters',
  tags: ['dog', 'characters'],
  file: 'svg/characters/doggie.svg',
  w: 100,
  h: 50,
  bytes: 1,
  ...over,
})

describe('filterAssets', () => {
  const items = [
    item({ id: 'a' }),
    item({ id: 'b', name: 'Coffee', tags: ['coffee', 'scenes'], category: 'scenes' }),
  ]
  it('returns everything for an empty query / "all"', () => {
    expect(filterAssets(items, {})).toHaveLength(2)
    expect(filterAssets(items, { query: '  ', category: 'all' })).toHaveLength(2)
  })
  it('matches name and tags case-insensitively', () => {
    expect(filterAssets(items, { query: 'DOG' }).map((i) => i.id)).toEqual(['a'])
    expect(filterAssets(items, { query: 'coff' }).map((i) => i.id)).toEqual(['b'])
  })
  it('filters by category', () => {
    expect(filterAssets(items, { category: 'scenes' }).map((i) => i.id)).toEqual(['b'])
    expect(filterAssets(items, { category: 'scenes', query: 'dog' })).toHaveLength(0)
  })
})

describe('fitSize', () => {
  it('scales the longer side to the target and keeps the ratio', () => {
    expect(fitSize(1024, 768, 512)).toEqual({ width: 512, height: 384 })
    expect(fitSize(375, 812, 406)).toEqual({ width: 188, height: 406 })
  })
  it('falls back to a square for invalid sizes', () => {
    expect(fitSize(0, 10, 300)).toEqual({ width: 300, height: 300 })
  })
})

describe('assetFileUrl', () => {
  it('builds a /asset-libs url', () => {
    expect(assetFileUrl('opendoodles', 'svg/a.svg')).toBe('/asset-libs/opendoodles/svg/a.svg')
  })
})

describe('shipped asset libraries', () => {
  const index = readJson<AssetLibIndex>(join(ROOT, 'index.json'))

  it('index.json lists exactly the library folders that have a manifest', () => {
    const folders = readdirSync(ROOT, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(ROOT, d.name, 'manifest.json')))
      .map((d) => d.name)
      .sort()
    expect(index.libraries.map((l) => l.id).sort()).toEqual(folders)
  })

  for (const lib of index.libraries) {
    describe(lib.id, () => {
      const manifest = readJson<AssetLibManifest>(join(ROOT, lib.manifest))

      it('carries license metadata and a LICENSE.txt', () => {
        expect(manifest.id).toBe(lib.id)
        expect(manifest.license.length).toBeGreaterThan(0)
        expect(['none-required', 'required']).toContain(manifest.attribution)
        if (manifest.attribution === 'required') expect(manifest.attributionText).toBeTruthy()
        expect(existsSync(join(ROOT, lib.id, 'LICENSE.txt'))).toBe(true)
      })

      it('count matches items; ids are unique; categories exist', () => {
        expect(manifest.count).toBe(manifest.items.length)
        expect(new Set(manifest.items.map((i) => i.id)).size).toBe(manifest.items.length)
        const cats = new Set(manifest.categories.map((c) => c.id))
        for (const i of manifest.items) expect(cats.has(i.category)).toBe(true)
      })

      it('every item is a real, standalone SVG with a positive size', () => {
        for (const i of manifest.items) {
          const p = join(ROOT, lib.id, i.file)
          expect(existsSync(p), i.file).toBe(true)
          const svg = readFileSync(p, 'utf8')
          expect(svg.startsWith('<svg'), i.file).toBe(true)
          expect(svg.endsWith('</svg>'), i.file).toBe(true)
          expect(svg, i.file).toMatch(/viewBox="/)
          expect(svg, i.file).not.toMatch(/<script/i)
          expect(svg, i.file).not.toMatch(/\son\w+=/i)
          expect(svg, i.file).not.toMatch(/(?:xlink:)?href="https?:/i)
          expect(i.w).toBeGreaterThan(0)
          expect(i.h).toBeGreaterThan(0)
          expect(i.bytes).toBe(Buffer.byteLength(svg))
        }
      })

      it('stays under the 25 MB per-file hosting limit', () => {
        for (const i of manifest.items) expect(i.bytes).toBeLessThan(25 * 1024 * 1024)
      })
    })
  }
})
