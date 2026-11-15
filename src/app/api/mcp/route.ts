import { NextRequest, NextResponse } from 'next/server'
import { checkAuth, handleMcpRequest, mcpRateLimit, mcpTokenConfigured } from '@/lib/mcp/server'
import { withLogging } from '@/lib/observability'

export const runtime = 'nodejs'
export const maxDuration = 120

// ─────────────────────────────────────────────────────────────
// POST /api/mcp — Model Context Protocol endpoint
// (Streamable HTTP, stateless profile; see src/lib/mcp/server.ts)
//
// Auth:     Authorization: Bearer <DESIGN_STUDIO_MCP_TOKEN>
// Disabled: until CANVIX_MCP_TOKEN is set (responds with a
//           JSON-RPC error explaining how to enable it).
// GET:      405 (no server-initiated SSE stream — spec-compliant)
// ─────────────────────────────────────────────────────────────


// ─────────────────────────────────────────────────────────────
// CORS (opt-in): lets a browser app (e.g. Sanjzha) call this endpoint.
// Set DESIGN_STUDIO_ALLOWED_ORIGINS="https://your-app.example,http://localhost:5500"
// Empty/unset = no CORS headers (same behaviour as before). Auth is still
// the Bearer token; no cookies are used, so credentials are not allowed.
// ─────────────────────────────────────────────────────────────
function allowedOrigins(): string[] {
  return (process.env.DESIGN_STUDIO_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

function corsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin')
  if (!origin || !allowedOrigins().includes(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Mcp-Protocol-Version',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  }
}

function withCors(req: NextRequest, res: NextResponse): NextResponse {
  for (const [k, v] of Object.entries(corsHeaders(req))) res.headers.set(k, v)
  return res
}

async function __canvix_post(req: NextRequest) {
  const authError = checkAuth(req)
  if (authError) {
    const status = authError.error?.code === -32001 ? 401 : 503
    return withCors(req, NextResponse.json(authError, { status }))
  }
  if (!mcpRateLimit(req)) {
    return withCors(req, NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Rate limit reached — max 120 requests/minute.' } },
      { status: 429 }
    ))
  }
  const outcome = await handleMcpRequest(req)
  if (outcome.status === 202) {
    return withCors(req, new NextResponse(null, { status: 202 }))
  }
  return withCors(req, NextResponse.json(outcome.body, { status: outcome.status }))
}

// stateless server: no SSE stream for server-initiated messages
async function __canvix_get() {
  return NextResponse.json(
    { jsonrpc: '2.0', id: null, error: { code: -32000, message: 'This MCP server is stateless — use POST. GET streams are not offered.' } },
    { status: 405, headers: { Allow: 'POST' } }
  )
}

async function __canvix_delete() {
  // no sessions to terminate (stateless)
  return new NextResponse(null, { status: 405, headers: { Allow: 'POST' } })
}

async function __canvix_put() {
  return new NextResponse(null, { status: 405, headers: { Allow: 'POST' } })
}

// let capability probes know whether the server is configured
async function __canvix_options(req: NextRequest) {
  const cors = corsHeaders(req)
  // CORS preflight (has Access-Control-Request-Method) → 204 with CORS headers
  if (req.headers.get('access-control-request-method')) {
    return new NextResponse(null, { status: Object.keys(cors).length ? 204 : 403, headers: cors })
  }
  return withCors(req, NextResponse.json(
    { mcp: mcpTokenConfigured() ? 'enabled' : 'disabled', transport: 'streamable-http', endpoint: '/api/mcp' },
    { status: 200, headers: { Allow: 'POST, OPTIONS' } }
  ))
}

// v0.12.5 (H7): opt-in request logging wrapper — passthrough
// unless CANVIX_LOG=requests (see src/lib/observability.ts)
export const POST = withLogging('POST /api/mcp', __canvix_post)
export const GET = withLogging('GET /api/mcp', __canvix_get)
export const DELETE = withLogging('DELETE /api/mcp', __canvix_delete)
export const PUT = withLogging('PUT /api/mcp', __canvix_put)
export const OPTIONS = withLogging('OPTIONS /api/mcp', __canvix_options)
