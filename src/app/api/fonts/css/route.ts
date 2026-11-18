import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { withLogging } from '@/lib/observability'
import { buildUpstreamCssUrl, rewriteFontCss } from '@/lib/fonts/proxy'

export const runtime = 'nodejs'
export const maxDuration = 30

// a modern desktop UA makes Google answer with woff2 + unicode-range subsets
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

/** GET /api/fonts/css?family=Cairo:wght@400;700&family=Inter:wght@400 … — first-party stylesheet */
async function __get(req: NextRequest) {
  const limit = checkRateLimit(req, 'fonts:css')
  if (!limit.ok) return rateLimitResponse(limit)
  const upstream = buildUpstreamCssUrl(req.nextUrl.searchParams.getAll('family'))
  if (!upstream) return NextResponse.json({ error: 'Unknown or invalid font family.' }, { status: 400 })
  try {
    const res = await fetch(upstream, { headers: { 'User-Agent': UA, Accept: 'text/css,*/*;q=0.1' } })
    if (!res.ok) return NextResponse.json({ error: `Font service answered ${res.status}.` }, { status: res.status === 400 ? 404 : 502 })
    return new Response(rewriteFontCss(await res.text()), {
      status: 200,
      headers: {
        'Content-Type': 'text/css; charset=utf-8',
        'Cache-Control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=31536000',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Could not reach the font service.' }, { status: 502 })
  }
}
export const GET = withLogging('GET /api/fonts/css', __get)
