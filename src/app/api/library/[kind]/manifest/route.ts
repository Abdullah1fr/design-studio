import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { withLogging } from '@/lib/observability'
import {
  DEFAULT_LIBRARY_OWNER,
  LIBRARY_REPOS,
  fetchFromGithub,
  isLibraryKind,
  parseManifest,
  type LibraryManifest,
} from '@/lib/library/github-library'

export const runtime = 'nodejs'
export const maxDuration = 30

/** per-instance cache so a burst of editors costs one GitHub call */
const CACHE_MS = 5 * 60 * 1000
const cache = new Map<string, { at: number; manifest: LibraryManifest }>()

/**
 * GET /api/library/[kind]/manifest — the searchable catalogue of one
 * private content library (sounds, …), read from the library repo's
 * manifest.json with the server-side read-only token. New uploads on
 * GitHub show up here within ~5 minutes, no redeploy.
 */
async function __get(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params
  if (!isLibraryKind(kind)) return NextResponse.json({ error: 'Unknown library.' }, { status: 404 })

  const limit = checkRateLimit(req, 'library:manifest')
  if (!limit.ok) return rateLimitResponse(limit)

  const token = process.env.GITHUB_LIB_TOKEN
  if (!token) {
    return NextResponse.json(
      { error: 'The content library is not connected on this server.', code: 'NO_TOKEN' },
      { status: 503 },
    )
  }

  const hit = cache.get(kind)
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return NextResponse.json(hit.manifest, {
      headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600' },
    })
  }

  try {
    const res = await fetchFromGithub({
      owner: process.env.GITHUB_LIB_OWNER || DEFAULT_LIBRARY_OWNER,
      repo: LIBRARY_REPOS[kind],
      path: 'manifest.json',
      token,
    })
    if (res.status === 404) {
      return NextResponse.json({ error: 'Library catalogue not found.', code: 'NO_MANIFEST' }, { status: 404 })
    }
    if (res.status === 401 || res.status === 403) {
      return NextResponse.json({ error: 'The library key was refused by GitHub.', code: 'BAD_TOKEN' }, { status: 502 })
    }
    if (!res.ok) {
      return NextResponse.json({ error: `GitHub answered ${res.status}.`, code: 'UPSTREAM' }, { status: 502 })
    }
    const manifest = parseManifest(kind, await res.json())
    cache.set(kind, { at: Date.now(), manifest })
    return NextResponse.json(manifest, {
      headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600' },
    })
  } catch {
    // stale beats nothing: serve the last good copy if we have one
    if (hit) return NextResponse.json(hit.manifest)
    return NextResponse.json({ error: 'Could not reach GitHub.', code: 'UPSTREAM' }, { status: 502 })
  }
}

export const GET = withLogging('GET /api/library/[kind]/manifest', __get)
