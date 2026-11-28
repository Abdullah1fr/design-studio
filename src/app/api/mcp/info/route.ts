import { NextRequest, NextResponse } from 'next/server'
import { MAX_BODY_BYTES, mcpRateLimitPerMinute, mcpTokenConfigured } from '@/lib/mcp/server'
import { mcpLimits } from '@/lib/mcp/keys'
import { buildTools, SERVER_VERSION } from '@/lib/mcp/tools'

export const runtime = 'nodejs'

// GET /api/mcp/info — public, secret-free description of the MCP server for
// the Settings page: is it enabled, limits, and the real tool list.
// The token itself is never returned.

type Category = 'Browse' | 'Create' | 'Edit' | 'AI' | 'Export & share'

const CATEGORY: Record<string, Category> = {
  list_templates: 'Browse', search_designs: 'Browse', get_design: 'Browse', get_design_content: 'Browse',
  list_fonts: 'Browse', get_capabilities: 'Browse', list_comments: 'Browse',
  create_design: 'Create', add_text: 'Create', add_shape: 'Create', add_image: 'Create',
  add_table: 'Create', add_chart: 'Create', add_embed: 'Create',
  set_background: 'Edit', update_element: 'Edit', delete_element: 'Edit', animate_page: 'Edit',
  generate_design: 'AI', generate_image: 'AI', vision_ground: 'AI',
  export_design: 'Export & share', comment_on_design: 'Export & share',
}

export async function GET(req: NextRequest) {
  const tools = buildTools({ req }).map((t) => ({
    name: t.name,
    category: CATEGORY[t.name] ?? 'Edit',
    description: (t.description || '').split('\n')[0].slice(0, 200),
  }))
  const origins = (process.env.DESIGN_STUDIO_ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean)
  const limits = mcpLimits()
  return NextResponse.json({
    // personal keys make the server usable by any signed-in account
    enabled: true,
    ownerTokenConfigured: mcpTokenConfigured(),
    version: SERVER_VERSION,
    endpoint: '/api/mcp',
    transport: 'streamable-http',
    /** all numbers are requests per minute; 0 = unlimited */
    limits: {
      perKeyPerMinute: limits.perKeyPerMinute,
      heavyPerMinute: limits.heavyPerMinute,
      ownerPerMinute: mcpRateLimitPerMinute(),
      maxKeysPerUser: limits.maxKeysPerUser,
      failedAuthPerMinute: limits.failedAuthPerMinute,
    },
    allowedOrigins: origins,
    maxRequestKB: Math.round(MAX_BODY_BYTES / 1024),
    tools,
  })
}
