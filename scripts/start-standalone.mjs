// Cross-platform production launcher for the Next.js standalone output.
// Keeps Windows users independent of Bun and POSIX environment syntax.
import { existsSync } from 'node:fs'

const serverPath = '.next/standalone/server.js'
if (!existsSync(serverPath)) {
  console.error('[start] Production output not found. Run "npm run build" first.')
  process.exit(1)
}

process.env.NODE_ENV = 'production'
await import('../.next/standalone/server.js')
