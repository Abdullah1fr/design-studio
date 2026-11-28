// ─────────────────────────────────────────────────────────────
// Canvix MCP server — MCP 2025-03-26 "Streamable HTTP" transport
// (stateless profile): every client message is an HTTP POST of a
// JSON-RPC 2.0 request/notification/response; the server answers
// requests with one application/json object, notifications with
// 202 Accepted, and does not offer the optional SSE stream.
// ─────────────────────────────────────────────────────────────

import type { NextRequest } from 'next/server'
import { buildTools, SERVER_VERSION, type ToolResult, type ToolDef } from './tools'
import { rateLimit } from '@/lib/ai/provider'
import { currentPrincipal } from './principal'
import { HEAVY_TOOLS, hitKey, mcpLimits } from './keys'

export const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05', '2025-06-18']
export const DEFAULT_PROTOCOL_VERSION = '2025-03-26'

// ── JSON-RPC types ───────────────────────────────────────────

export interface JsonRpcRequest {
  jsonrpc?: '2.0'
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
  /** present only on client→server responses (resuming streams etc.) */
  result?: unknown
  error?: JsonRpcError
}

export interface JsonRpcError {
  code: number
  message: string
  data?: unknown
}

export interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: string | number | null
  result?: unknown
  error?: JsonRpcError
}

const PARSE_ERROR = -32700
const INVALID_REQUEST = -32600
const METHOD_NOT_FOUND = -32601
const INVALID_PARAMS = -32602
const INTERNAL_ERROR = -32603
const SERVER_NOT_CONFIGURED = -32000
const UNAUTHORIZED = -32001
const REQUEST_TOO_LARGE = -32002

// ── auth ─────────────────────────────────────────────────────

/** Timing-safe token comparison (both must be non-empty to match). */
function tokenMatches(expected: string, provided: string): boolean {
  if (!expected || !provided) return false
  const a = Buffer.from(expected)
  const b = Buffer.from(provided)
  if (a.length !== b.length) {
    // still burn a comparison to keep timing uniform
    a.compare(Buffer.alloc(a.length))
    return false
  }
  return a.compare(b) === 0
}

export function mcpTokenConfigured(): boolean {
  return Boolean(process.env.DESIGN_STUDIO_MCP_TOKEN || process.env.CANVIX_MCP_TOKEN)
}

/**
 * `pathToken`: secret carried in the URL (`/api/mcp/<token>`) for clients that
 * can only be given a URL (e.g. claude.ai custom connectors). When provided it
 * is used instead of the Authorization header.
 */
export function checkAuth(req: NextRequest, pathToken?: string): JsonRpcResponse | null {
  // Keep the legacy name as a fallback so existing deployments do not break.
  const expected = process.env.DESIGN_STUDIO_MCP_TOKEN?.trim() || process.env.CANVIX_MCP_TOKEN?.trim() || ''
  if (!expected) {
    return {
      jsonrpc: '2.0',
      id: null,
      error: {
        code: SERVER_NOT_CONFIGURED,
        message:
          'The Design Studio MCP server is disabled: set DESIGN_STUDIO_MCP_TOKEN in the server environment to enable it. See the Arabic integration guide.',
      },
    }
  }
  const header = req.headers.get('authorization') ?? ''
  const bearer = pathToken !== undefined ? pathToken.trim() : header.replace(/^Bearer\s+/i, '').trim()
  if (!tokenMatches(expected, bearer)) {
    return {
      jsonrpc: '2.0',
      id: null,
      error: { code: UNAUTHORIZED, message: 'Unauthorized — send "Authorization: Bearer <DESIGN_STUDIO_MCP_TOKEN>".' },
    }
  }
  // spec security note: validate Origin when present (DNS-rebinding guard)
  const origin = req.headers.get('origin')
  if (origin) {
    try {
      const originHost = new URL(origin).host
      const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? ''
      if (originHost && host && originHost !== host) {
        return {
          jsonrpc: '2.0',
          id: null,
          error: { code: INVALID_REQUEST, message: 'Cross-origin requests are not accepted by the MCP endpoint.' },
        }
      }
    } catch {
      return {
        jsonrpc: '2.0',
        id: null,
        error: { code: INVALID_REQUEST, message: 'Invalid Origin header.' },
      }
    }
  }
  return null
}

// ── message classification ───────────────────────────────────

function isNotification(msg: JsonRpcRequest): boolean {
  return typeof msg.method === 'string' && msg.id === undefined
}
function isClientResponse(msg: JsonRpcRequest): boolean {
  return msg.method === undefined && (msg.result !== undefined || msg.error !== undefined)
}

// ── protocol handlers ─────────────────────────────────────────

function errorResponse(id: string | number | null, code: number, message: string, data?: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error: { code, message, ...(data !== undefined ? { data } : {}) } }
}

export function handleInitialize(msg: JsonRpcRequest): JsonRpcResponse {
  const requested = typeof msg.params?.protocolVersion === 'string' ? (msg.params.protocolVersion as string) : ''
  const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requested) ? requested : DEFAULT_PROTOCOL_VERSION
  return {
    jsonrpc: '2.0',
    id: msg.id ?? null,
    result: {
      protocolVersion,
      capabilities: {
        tools: { listChanged: false },
        resources: {},
        prompts: {},
        logging: {},
      },
      serverInfo: {
        name: 'design-studio',
        version: SERVER_VERSION,
        title: 'Design Studio — AI design engine',
      },
      instructions:
        'Design Studio is a self-hosted design engine. Every tool creates or edits real, editable designs: ' +
        'create/generate designs, add text/shapes/images/tables/charts/embeds, restyle, animate, comment and export (svg/png/json). ' +
        'Start with get_capabilities, then list_templates / search_designs. Edits made here appear live to humans in the editor.',
    },
  }
}

function toolsList(msg: JsonRpcRequest, tools: ToolDef[]): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id: msg.id ?? null,
    result: {
      tools: tools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      })),
    },
  }
}

async function toolsCall(msg: JsonRpcRequest, tools: ToolDef[]): Promise<JsonRpcResponse> {
  const id = msg.id ?? null
  const name = typeof msg.params?.name === 'string' ? (msg.params.name as string) : ''
  const args = (msg.params?.arguments && typeof msg.params.arguments === 'object' ? msg.params.arguments : {}) as Record<string, unknown>
  const tool = tools.find((t) => t.name === name)
  if (!tool) {
    return errorResponse(id, INVALID_PARAMS, `Unknown tool "${name}". Call tools/list for the available tools.`)
  }
  // heavy tools (AI generation, export) have a tighter per-key budget
  const principal = currentPrincipal()
  if (principal.keyId && HEAVY_TOOLS.has(name) && !(await hitKey(principal.keyId, 'heavy', mcpLimits().heavyPerMinute))) {
    return errorResponse(id, -32000, `Rate limit: "${name}" is a heavy tool — max ${mcpLimits().heavyPerMinute} calls per minute per key. Wait a moment and retry.`)
  }
  try {
    const result: ToolResult = await tool.handler(args)
    return { jsonrpc: '2.0', id, result: { content: result.content, isError: result.isError ?? false } }
  } catch (err) {
    // never leak stack traces to the wire
    const message = err instanceof Error ? `Tool execution failed: ${err.message.slice(0, 200)}` : 'Tool execution failed.'
    return errorResponse(id, INTERNAL_ERROR, message)
  }
}

// ── entry point ───────────────────────────────────────────────

export interface McpOutcome {
  status: number
  body: JsonRpcResponse | JsonRpcResponse[] | null
}

/** Hard cap on request body size (protects memory; batch is capped at 32 anyway). */
export const MAX_BODY_BYTES = 1024 * 1024

export class BodyTooLargeError extends Error {
  constructor() {
    super(`Request body exceeds the ${Math.round(MAX_BODY_BYTES / 1024)} KB limit.`)
    this.name = 'BodyTooLargeError'
  }
}

/** Read a request body while enforcing a byte cap (works for chunked bodies too). */
export async function readBodyCapped(req: NextRequest, capBytes: number = MAX_BODY_BYTES): Promise<string> {
  const declared = Number(req.headers.get('content-length') ?? '0')
  if (declared > capBytes) throw new BodyTooLargeError()
  if (!req.body) return ''
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      total += value.byteLength
      if (total > capBytes) {
        await reader.cancel().catch(() => undefined)
        throw new BodyTooLargeError()
      }
      chunks.push(value)
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8')
}

/** Anything handleMcpText needs from the transport layer. */
export type McpRequestContext = Pick<NextRequest, 'headers'>

/**
 * Core JSON-RPC processing over an already-read body string.
 * Exported for unit tests (no HTTP involved).
 */
export async function handleMcpText(text: string, req: McpRequestContext): Promise<McpOutcome> {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { status: 400, body: errorResponse(null, PARSE_ERROR, 'Invalid JSON body.') }
  }

  const messages: JsonRpcRequest[] = Array.isArray(parsed) ? (parsed as JsonRpcRequest[]) : [parsed as JsonRpcRequest]
  if (!messages.length) {
    return { status: 400, body: errorResponse(null, INVALID_REQUEST, 'Empty batch.') }
  }
  if (messages.length > 32) {
    return { status: 400, body: errorResponse(null, INVALID_REQUEST, 'Batch too large (max 32 messages).') }
  }

  const responses: JsonRpcResponse[] = []
  for (const msg of messages) {
    if (!msg || typeof msg !== 'object' || typeof msg.method !== 'string') {
      // malformed entry — respond as an error if it looks like a request, else drop
      if (msg && typeof msg === 'object' && 'id' in (msg as object)) {
        responses.push(errorResponse((msg as JsonRpcRequest).id ?? null, INVALID_REQUEST, 'Invalid JSON-RPC message.'))
      }
      continue
    }

    // notifications & client responses → accepted, nothing to answer
    if (isNotification(msg) || isClientResponse(msg)) continue

    switch (msg.method) {
      case 'initialize':
        responses.push(handleInitialize(msg))
        break
      case 'ping':
        responses.push({ jsonrpc: '2.0', id: msg.id ?? null, result: {} })
        break
      case 'tools/list':
        responses.push(toolsList(msg, buildTools({ req })))
        break
      case 'tools/call':
        responses.push(await toolsCall(msg, buildTools({ req })))
        break
      case 'resources/list':
        responses.push({ jsonrpc: '2.0', id: msg.id ?? null, result: { resources: [] } })
        break
      case 'resources/templates/list':
        responses.push({ jsonrpc: '2.0', id: msg.id ?? null, result: { resourceTemplates: [] } })
        break
      case 'prompts/list':
        responses.push({ jsonrpc: '2.0', id: msg.id ?? null, result: { prompts: [] } })
        break
      case 'completion/complete':
        responses.push({ jsonrpc: '2.0', id: msg.id ?? null, result: { completion: { values: [], total: 0, hasMore: false } } })
        break
      default:
        responses.push(errorResponse(msg.id ?? null, METHOD_NOT_FOUND, `Method "${msg.method}" is not supported.`))
    }
  }

  if (!responses.length) {
    // only notifications / responses were sent
    return { status: 202, body: null }
  }
  return { status: 200, body: responses.length === 1 ? responses[0] : responses }
}

/**
 * Process an HTTP POST (single message or batch).
 * - notifications / client responses only → 202 Accepted, no body
 * - requests → 200 with one JSON object, or an array for multi-request batches
 * - body over MAX_BODY_BYTES → 413 with a JSON-RPC error
 */
export async function handleMcpRequest(req: NextRequest): Promise<McpOutcome> {
  let text: string
  try {
    text = await readBodyCapped(req)
  } catch (err) {
    if (err instanceof BodyTooLargeError) {
      return { status: 413, body: errorResponse(null, REQUEST_TOO_LARGE, err.message) }
    }
    throw err
  }
  return handleMcpText(text, req)
}

/**
 * Requests per minute per IP for the OWNER token (the server operator). Personal
 * keys are limited per key instead — see keys.ts. DESIGN_STUDIO_MCP_RATE_LIMIT
 * overrides it, and 0 = unlimited.
 */
export function mcpRateLimitPerMinute(): number {
  const raw = process.env.DESIGN_STUDIO_MCP_RATE_LIMIT?.trim()
  if (raw === undefined || raw === '') return 120
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 120
}

export function mcpRateLimit(req: NextRequest): boolean {
  const limit = mcpRateLimitPerMinute()
  if (limit === 0) return true
  return rateLimit('mcp', req, limit, 60).ok
}
