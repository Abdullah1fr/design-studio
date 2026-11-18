import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { withLogging } from '@/lib/observability'
import { isSafeGstaticPath } from '@/lib/fonts/proxy'

export const runtime = 'nodejs'
export const maxDuration = 30

/** GET /api/fonts/file?p=<gstatic path> — one font file, relayed and cached for a year */
async function __get(req: NextRequest) {
  const limit = checkRateLimit(req, 'fonts:file')
  if (!limit.ok) return rateLimitResponse(limit)
  const p = req.nextUrl.searchParams.get('p')
  if (!isSafeGstaticPath(p)) return NextResponse.json({ error: 'Bad font path.' }, { status: 400 })
  try {
    const res = await fetch('https://fonts.gstatic.com' + p)
    if (res.status === 404) return NextResponse.json({ error: 'Font file not found.' }, { status: 404 })
    if (!res.ok || !res.body) return NextResponse.json({ error: `Font host answered ${res.status}.` }, { status: 502 })
    const type = res.headers.get('content-type') ?? ''
    if (!/^(font\/|application\/(font|octet-stream|x-font))/i.test(type)) return NextResponse.json({ error: 'Not a font file.' }, { status: 502 })
    return new Response(res.body, {
      status: 200,
      headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
    })
  } catch {
    return NextResponse.json({ error: 'Could not reach the font host.' }, { status: 502 })
  }
}
export const GET = withLogging('GET /api/fonts/file', __get)
