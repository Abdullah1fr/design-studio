import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { withLogging } from '@/lib/observability'
import {
  DEFAULT_LIBRARY_OWNER,
  LIBRARY_REPOS,
  contentTypeFor,
  fetchFromGithub,
  isLibraryKind,
  isSafeLibraryPath,
} from '@/lib/library/github-library'

export const runtime = 'nodejs'
export const maxDuration = 30

/**
 * GET /api/library/[kind]/file?path=files/<category>/<name>.<ext> —
 * one library file, fetched from the private repo with the server-side
 * token and sent back with long cache headers (the CDN and the browser
 * keep it, so the second play never touches GitHub).
 */
async function __get(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params
  if (!isLibraryKind(kind)) return NextResponse.json({ error: 'Unknown library.' }, { status: 404 })

  const path = req.nextUrl.searchParams.get('path')
  if (!isSafeLibraryPath(kind, path)) return NextResponse.json({ error: 'Bad file path.' }, { status: 400 })

  const limit = checkRateLimit(req, 'library:file')
  if (!limit.ok) return rateLimitResponse(limit)

  const token = process.env.GITHUB_LIB_TOKEN
  if (!token) {
    return NextResponse.json(
      { error: 'The content library is not connected on this server.', code: 'NO_TOKEN' },
      { status: 503 },
    )
  }

  try {
    const res = await fetchFromGithub({
      owner: process.env.GITHUB_LIB_OWNER || DEFAULT_LIBRARY_OWNER,
      repo: LIBRARY_REPOS[kind],
      path,
      token,
    })
    if (res.status === 404) return NextResponse.json({ error: 'File not found.' }, { status: 404 })
    if (!res.ok) return NextResponse.json({ error: `GitHub answered ${res.status}.` }, { status: 502 })
    const bytes = await res.arrayBuffer()
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': contentTypeFor(path),
        'Content-Length': String(bytes.byteLength),
        // library files are keyed by id; a replaced file shows up after a day at most
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Could not reach GitHub.' }, { status: 502 })
  }
}

export const GET = withLogging('GET /api/library/[kind]/file', __get)
