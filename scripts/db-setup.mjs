// Cross-platform equivalent of the former Bash db-setup.sh.
// Works from Windows cmd/PowerShell as well as macOS/Linux shells.
import net from 'node:net'
import { spawnSync } from 'node:child_process'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('[db] DATABASE_URL is not set. Copy .env.example to .env and keep the local default, or configure your PostgreSQL URL.')
  process.exit(1)
}

function runNpm(args, env = process.env) {
  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32',
  })
  if (result.error) {
    console.error(`[db] Could not start ${command}: ${result.error.message}`)
    return 1
  }
  return result.status ?? 1
}

function migrationUrl(raw) {
  try {
    const url = new URL(raw)
    const isSupabasePooler = url.hostname.endsWith('.pooler.supabase.com')
    const isTransactionPooler = url.port === '6543' || url.searchParams.get('pgbouncer') === 'true'
    if (isSupabasePooler && isTransactionPooler) {
      url.port = '5432'
      url.searchParams.delete('pgbouncer')
      url.searchParams.delete('connection_limit')
    }
    const hostname = url.hostname.replace(/^\[|\]$/g, '')
    const local = ['localhost', '127.0.0.1', '::1'].includes(hostname)
    if (!local && !url.searchParams.has('sslmode') && !url.searchParams.has('ssl')) {
      url.searchParams.set('sslmode', 'require')
    }
    return url.toString()
  } catch {
    return raw
  }
}

async function waitForLocalPostgres(rawUrl) {
  let url
  try { url = new URL(rawUrl) } catch { return }
  const hostname = url.hostname.replace(/^\[|\]$/g, '')
  if (!['localhost', '127.0.0.1', '::1'].includes(hostname)) return
  const port = Number(url.port || 5432)
  console.log(`[db] Waiting for local PostgreSQL at ${hostname}:${port} (up to 60 seconds)…`)
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    const connected = await new Promise((resolve) => {
      const socket = net.createConnection({ host: hostname, port })
      socket.setTimeout(1200)
      socket.once('connect', () => { socket.destroy(); resolve(true) })
      socket.once('error', () => { socket.destroy(); resolve(false) })
      socket.once('timeout', () => { socket.destroy(); resolve(false) })
    })
    if (connected) {
      console.log('[db] PostgreSQL is accepting connections.')
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }
  throw new Error('PostgreSQL did not become reachable. Check Docker Desktop and run "docker compose ps".')
}

console.log('── Design Studio database setup ──')
try {
  await waitForLocalPostgres(databaseUrl)
} catch (error) {
  console.error(`[db] ${error.message}`)
  process.exit(1)
}

console.log('[1/3] Generating Prisma client…')
if (runNpm(['exec', '--', 'prisma', 'generate']) !== 0) process.exit(1)

const migrateUrl = migrationUrl(databaseUrl)
if (migrateUrl !== databaseUrl) console.log('[db] Supabase migrations will use the session pooler on port 5432.')
const migrateEnv = { ...process.env, DATABASE_URL: migrateUrl }

console.log('[2/3] Applying database migrations…')
let migrateStatus = runNpm(['exec', '--', 'prisma', 'migrate', 'deploy'], migrateEnv)
if (migrateStatus !== 0) {
  console.log('[db] Migration deploy did not complete. Trying the documented baseline recovery for an existing schema…')
  const baselineStatus = runNpm(['exec', '--', 'prisma', 'migrate', 'resolve', '--applied', '0001_init'], migrateEnv)
  if (baselineStatus !== 0) {
    console.error('[db] Migration failed. Check DATABASE_URL, PostgreSQL availability, and the full error above.')
    process.exit(migrateStatus)
  }
  migrateStatus = runNpm(['exec', '--', 'prisma', 'migrate', 'deploy'], migrateEnv)
  if (migrateStatus !== 0) process.exit(migrateStatus)
}

console.log('[3/3] Seeding the built-in template library…')
if (runNpm(['exec', '--', 'tsx', 'prisma/seed.ts']) !== 0) process.exit(1)
console.log('── Database ready. You can now run "npm run dev". ──')
