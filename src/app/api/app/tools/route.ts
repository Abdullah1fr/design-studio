import { NextRequest, NextResponse } from 'next/server'
import { authenticateApp, toGeminiSchema } from '@/lib/mcp/app-auth'
import { buildTools, SERVER_VERSION } from '@/lib/mcp/tools'

export const runtime = 'nodejs'

// GET /api/app/tools — the design tools in two shapes, for a first-party app:
//   functionDeclarations  → paste straight into Gemini's `tools: [{ functionDeclarations }]`
//   tools[].inputSchema   → plain JSON Schema (other model providers)
// Auth: Authorization: Bearer <DESIGN_STUDIO_APP_KEY>   (server-to-server only)
export async function GET(req: NextRequest) {
  const auth = authenticateApp(req)
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  const tools = buildTools({ req })
  return NextResponse.json({
    version: SERVER_VERSION,
    count: tools.length,
    functionDeclarations: tools.map((t) => ({
      name: t.name,
      description: t.description.slice(0, 1000),
      parameters: toGeminiSchema(t.inputSchema),
    })),
    tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
