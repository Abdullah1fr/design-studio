import { describe, expect, it } from 'vitest'
import {
  contentTypeFor,
  fetchFromGithub,
  githubContentsUrl,
  isLibraryKind,
  isSafeLibraryPath,
  parseManifest,
} from './github-library'
import { filterLibrary } from './client'

describe('library paths', () => {
  it('accepts files/<category>/<name>.<ext> for sounds', () => {
    expect(isSafeLibraryPath('sounds', 'files/ambient/random-background-falls.mp3')).toBe(true)
    expect(isSafeLibraryPath('sounds', 'files/ui/click.wav')).toBe(true)
  })
  it('refuses traversal, absolute paths, other roots and other extensions', () => {
    for (const p of [
      'files/../manifest.json',
      '/files/ui/click.mp3',
      'manifest.json',
      'files/ui/click.png',
      'files/UI/click.mp3',
      'files/ui/sub/click.mp3',
      'files/ui/click.mp3?x=1',
      'files//click.mp3',
      '',
      null,
      42,
    ]) {
      expect(isSafeLibraryPath('sounds', p)).toBe(false)
    }
  })
  it('knows its kinds', () => {
    expect(isLibraryKind('sounds')).toBe(true)
    expect(isLibraryKind('toString')).toBe(false)
    expect(isLibraryKind('illustrations')).toBe(false)
  })
  it('maps content types and builds the contents URL', () => {
    expect(contentTypeFor('files/a/b.mp3')).toBe('audio/mpeg')
    expect(contentTypeFor('files/a/b.wav')).toBe('audio/wav')
    expect(githubContentsUrl('Me', 'ds-lib-sounds', 'files/a/b c.mp3')).toBe(
      'https://api.github.com/repos/Me/ds-lib-sounds/contents/files/a/b%20c.mp3',
    )
  })
})

describe('parseManifest', () => {
  const good = { id: 'a', name: 'A', category: 'ui', file: 'files/ui/a.mp3', seconds: 1.5, bytes: 10, license: 'CC0' }
  it('keeps good entries and drops unsafe / duplicate / nameless ones', () => {
    const m = parseManifest('sounds', {
      updated: '2026-11-16',
      items: [good, { ...good }, { ...good, id: 'b', file: 'files/../x.mp3' }, { ...good, id: 'c', name: '' }, null, 7],
    })
    expect(m.items.map((i) => i.id)).toEqual(['a'])
    expect(m.items[0].license).toBe('CC0')
    expect(m.updated).toBe('2026-11-16')
  })
  it('survives garbage', () => {
    expect(parseManifest('sounds', null).items).toEqual([])
    expect(parseManifest('sounds', { items: 'nope' }).items).toEqual([])
  })
  it('marks a missing licence as unverified, never as cleared', () => {
    const m = parseManifest('sounds', { items: [{ id: 'a', name: 'A', file: 'files/ui/a.mp3' }] })
    expect(m.items[0].license).toBe('unverified')
  })
})

describe('fetchFromGithub', () => {
  it('sends the token as a Bearer header and asks for raw bytes', async () => {
    let seen: { url: string; init?: RequestInit } | null = null
    const fake = (async (url: string, init?: RequestInit) => {
      seen = { url, init }
      return new Response('x')
    }) as unknown as typeof fetch
    await fetchFromGithub({ owner: 'Me', repo: 'r', path: 'manifest.json', token: 'T', fetchImpl: fake })
    const h = seen!.init!.headers as Record<string, string>
    expect(h.Authorization).toBe('Bearer T')
    expect(h.Accept).toBe('application/vnd.github.raw+json')
    expect(seen!.url).toBe('https://api.github.com/repos/Me/r/contents/manifest.json')
  })
})

describe('filterLibrary', () => {
  const items = parseManifest('sounds', {
    items: [
      { id: 'ui-click', name: 'UI Click', category: 'interface', file: 'files/interface/ui-click.mp3' },
      { id: 'big-boom', name: 'Big Boom', category: 'impacts', file: 'files/impacts/big-boom.mp3' },
    ],
  }).items
  it('filters by words and category', () => {
    expect(filterLibrary(items, 'click', 'all').map((i) => i.id)).toEqual(['ui-click'])
    expect(filterLibrary(items, 'big boom', 'all').map((i) => i.id)).toEqual(['big-boom'])
    expect(filterLibrary(items, '', 'impacts').map((i) => i.id)).toEqual(['big-boom'])
    expect(filterLibrary(items, 'click', 'impacts')).toEqual([])
    expect(filterLibrary(items, '', 'all')).toHaveLength(2)
  })
})

describe('top picks', () => {
  it('resolves picks in order and skips ids the catalogue lacks', async () => {
    const { TOP_PICKS, resolveTopPicks } = await import('./top-picks')
    expect(TOP_PICKS).toHaveLength(20)
    expect(new Set(TOP_PICKS.map((p) => p.id)).size).toBe(20)
    const items = parseManifest('sounds', {
      items: [
        { id: TOP_PICKS[3].id, name: 'x', file: 'files/whoosh/a.mp3' },
        { id: TOP_PICKS[0].id, name: 'y', file: 'files/whoosh/b.mp3' },
        { id: 'not-a-pick', name: 'z', file: 'files/whoosh/c.mp3' },
      ],
    }).items
    expect(resolveTopPicks(items).map((p) => p.entry.id)).toEqual([TOP_PICKS[0].id, TOP_PICKS[3].id])
  })
})
