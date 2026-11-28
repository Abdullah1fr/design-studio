'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bot, Check, Eye, EyeOff, KeyRound, LogIn, Plug, Plus, RefreshCw, Search, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Block, Card, Code, CodeBlock, CopyButton, Row, Segmented, StatusPill, useCopy, type Tone } from './ui'
import type { SettingsUser } from './AccountSettings'

interface McpTool { name: string; category: string; description: string }
interface McpKeyRow { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null }
interface McpInfo {
  enabled: boolean
  ownerTokenConfigured: boolean
  version: string
  limits: { perKeyPerMinute: number; heavyPerMinute: number; ownerPerMinute: number; maxKeysPerUser: number; failedAuthPerMinute: number }
  maxRequestKB: number
  allowedOrigins: string[]
  tools: McpTool[]
}

const perMin = (n: number) => (n === 0 ? 'Unlimited' : `${n.toLocaleString()} / min`)
const ago = (iso: string | null) => {
  if (!iso) return 'never'
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 90) return 'just now'
  if (s < 5400) return `${Math.round(s / 60)} min ago`
  if (s < 129600) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86400)} d ago`
}

type ClientId = 'url' | 'desktop' | 'code' | 'cursor' | 'http'

const CLIENTS: { id: ClientId; label: string; note: string }[] = [
  { id: 'url', label: 'URL connector', note: 'For apps that ask only for a name and a URL (like adding GitHub). The secret is part of the link — treat it like a password.' },
  { id: 'desktop', label: 'Claude Desktop', note: 'Add to claude_desktop_config.json, then restart the app. Uses the mcp-remote bridge, so Node.js must be installed.' },
  { id: 'code', label: 'Claude Code', note: 'Run once in a terminal.' },
  { id: 'cursor', label: 'Cursor / VS Code', note: 'Add to your MCP settings file (Cursor: Settings → MCP).' },
  { id: 'http', label: 'Raw HTTP', note: 'Any MCP client or script can POST JSON-RPC with a Bearer token. This lists the tools.' },
]

function buildSnippet(client: ClientId, origin: string, tok: string): string {
  const endpoint = `${origin}/api/mcp`
  switch (client) {
    case 'url':
      return `${endpoint}/${tok}`
    case 'desktop':
      return JSON.stringify({ mcpServers: { 'design-studio': { command: 'npx', args: ['-y', 'mcp-remote', endpoint, '--header', `Authorization: Bearer ${tok}`] } } }, null, 2)
    case 'code':
      return `claude mcp add --transport http design-studio ${endpoint} --header "Authorization: Bearer ${tok}"`
    case 'cursor':
      return JSON.stringify({ mcpServers: { 'design-studio': { url: endpoint, headers: { Authorization: `Bearer ${tok}` } } } }, null, 2)
    case 'http':
      return `curl -X POST ${endpoint} \\\n  -H "Authorization: Bearer ${tok}" \\\n  -H "Content-Type: application/json" \\\n  -H "Accept: application/json, text/event-stream" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`
  }
}

function randomToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

const mask = (t: string) => (t.length > 10 ? `${t.slice(0, 4)}••••••••${t.slice(-4)}` : '••••••••')

function StepHeader({ n, done, title, hint }: { n: number; done?: boolean; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3 mb-3">
      <span className={cn(
        'mt-px h-6 w-6 shrink-0 rounded-full flex items-center justify-center text-[11.5px] font-bold',
        done ? 'bg-emerald-500/20 text-emerald-300' : 'bg-gradient-to-br from-[#7630D7] to-[#02C0CC] text-white'
      )}>
        {done ? <Check size={13} /> : n}
      </span>
      <div className="min-w-0">
        <div className="text-[13.5px] font-semibold leading-tight">{title}</div>
        {hint && <div className="text-[12px] text-white/50 mt-1 leading-snug">{hint}</div>}
      </div>
    </div>
  )
}

export function McpSettings({ user, onSignIn }: { user: SettingsUser | null; onSignIn: () => void }) {
  const [info, setInfo] = useState<McpInfo | null>(null)
  const [infoError, setInfoError] = useState(false)
  const [token, setToken] = useState('')
  const [reveal, setReveal] = useState(false)
  const [client, setClient] = useState<ClientId>('url')
  const [test, setTest] = useState<{ state: 'idle' | 'running' | 'ok' | 'fail'; message: string }>({ state: 'idle', message: '' })
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const { copied, copy } = useCopy()

  // personal keys (signed-in accounts)
  const [keys, setKeys] = useState<McpKeyRow[] | null>(null)
  const [keysError, setKeysError] = useState('')
  const [keyName, setKeyName] = useState('')
  const [creating, setCreating] = useState(false)
  const [justCreated, setJustCreated] = useState<string | null>(null)
  const loadKeys = useCallback(() => {
    if (!user) { setKeys(null); return }
    setKeysError('')
    fetch('/api/mcp/keys', { cache: 'no-store' })
      .then(async (r) => (r.ok ? ((await r.json()) as { keys: McpKeyRow[] }).keys : Promise.reject(new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || 'failed'))))
      .then(setKeys)
      .catch((e: Error) => setKeysError(e.message === 'failed' ? 'Could not load your keys.' : e.message))
  }, [user])
  useEffect(loadKeys, [loadKeys])
  const createKey = async () => {
    setCreating(true); setKeysError('')
    try {
      const res = await fetch('/api/mcp/keys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: keyName }) })
      const data = (await res.json().catch(() => ({}))) as { key?: string; row?: McpKeyRow; error?: string }
      if (!res.ok || !data.key || !data.row) { setKeysError(data.error || 'Could not create the key.'); return }
      setKeys((k) => [data.row!, ...(k ?? [])])
      setJustCreated(data.key); setToken(data.key); setReveal(true); setKeyName(''); setTest({ state: 'idle', message: '' })
    } catch { setKeysError('Could not reach the server.') } finally { setCreating(false) }
  }
  const revokeKey = async (id: string) => {
    if (!window.confirm('Revoke this key? Any AI app using it stops working immediately.')) return
    const res = await fetch(`/api/mcp/keys/${id}`, { method: 'DELETE' })
    if (res.ok) { setKeys((k) => (k ?? []).filter((x) => x.id !== id)); if (justCreated) setJustCreated(null) } else setKeysError('Could not revoke the key.')
  }

  const load = useCallback(() => {
    setInfoError(false)
    fetch('/api/mcp/info')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then((d: McpInfo) => setInfo(d))
      .catch(() => setInfoError(true))
  }, [])
  useEffect(load, [load])

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-site.example.com'
  const tok = token.trim()
  const realSnippet = buildSnippet(client, origin, tok || 'YOUR_TOKEN')
  const shownSnippet = buildSnippet(client, origin, tok ? (reveal ? tok : mask(tok)) : 'YOUR_TOKEN')
  const clientMeta = CLIENTS.find((c) => c.id === client)!

  const runTest = async () => {
    setTest({ state: 'running', message: '' })
    const t0 = performance.now()
    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      })
      const ms = Math.round(performance.now() - t0)
      if (res.status === 401) return setTest({ state: 'fail', message: 'The server is on, but it does not accept this key. It may have been revoked, or mistyped.' })
      if (res.status === 503) return setTest({ state: 'fail', message: 'The server has no owner token set — use a personal key instead.' })
      if (res.status === 429) return setTest({ state: 'fail', message: 'Rate limit reached — wait a minute and try again.' })
      if (!res.ok) return setTest({ state: 'fail', message: `Unexpected response from the server (${res.status}).` })
      const data = (await res.json().catch(() => null)) as { result?: { tools?: unknown[] } } | null
      const n = data?.result?.tools?.length
      setTest({ state: 'ok', message: `Connected in ${ms} ms${n ? ` — ${n} tools available` : ''}.` })
    } catch {
      setTest({ state: 'fail', message: 'Could not reach the server. Check your connection.' })
    }
  }

  const status: { tone: Tone; label: string } =
    infoError ? { tone: 'bad', label: 'Unavailable' } : !info ? { tone: 'idle', label: 'Checking' } : { tone: 'good', label: 'Online' }

  const categories = useMemo(() => ['All', ...Array.from(new Set((info?.tools ?? []).map((t) => t.category)))], [info])
  const visibleTools = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (info?.tools ?? []).filter((t) =>
      (category === 'All' || t.category === category) &&
      (!q || t.name.includes(q) || t.description.toLowerCase().includes(q)))
  }, [info, query, category])

  const rate = info ? perMin(info.limits.perKeyPerMinute) : '—'

  return (
    <div className="space-y-5">
      {/* status hero */}
      <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#7630D7]/15 via-transparent to-[#02C0CC]/10 p-4 sm:p-5">
        <div className="flex items-start gap-3.5">
          <span className="h-11 w-11 shrink-0 rounded-2xl bg-gradient-to-br from-[#7630D7] to-[#02C0CC] flex items-center justify-center text-white shadow-lg shadow-[#7630D7]/25">
            <Bot size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h3 className="text-[15px] font-semibold">Design Studio MCP server</h3>
              <span data-testid="mcp-status"><StatusPill tone={status.tone}>{status.label}</StatusPill></span>
            </div>
            <p className="text-[12.5px] text-white/55 mt-1 leading-snug">
              Let Claude, Cursor and any other app that supports MCP design inside your Design Studio. Each person connects with their own key and only touches their own designs.
            </p>
          </div>
          <button onClick={load} aria-label="Refresh status" className="h-8 w-8 shrink-0 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition-colors">
            <RefreshCw size={14} />
          </button>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
          {[
            ['Tools', info ? String(info.tools.length) : '—'],
            ['Per key', rate],
            ['Max request', info ? `${info.maxRequestKB} KB` : '—'],
            ['Version', info ? info.version : '—'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-black/20 border border-white/[0.07] px-3 py-2">
              <dt className="text-[10.5px] uppercase tracking-wider text-white/40 font-semibold">{k}</dt>
              <dd className="text-[14px] font-semibold tabular-nums mt-0.5">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* connect */}
      <Card title="Connect an AI app" description="Three steps. Your key is shown once and only a fingerprint is stored — if you lose it, revoke it and create another.">
        <Block>
          <StepHeader n={1} done={Boolean(user && keys && keys.length)} title="Create your personal key" hint="A key links an AI app to your account, so it can only see and edit your designs." />
          {!user ? (
            <div className="rounded-xl border border-white/10 bg-black/20 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <p className="text-[12.5px] text-white/60 flex-1 leading-snug">Sign in to create keys. It takes one click with Google, and signing in stays optional everywhere else.</p>
              <Button className="btn-cv rounded-xl gap-2 max-sm:w-full" onClick={onSignIn}><LogIn size={14} /> Sign in</Button>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={keyName} maxLength={60} onChange={(e) => setKeyName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !creating) void createKey() }}
                  placeholder="Name it, e.g. Claude on my laptop" aria-label="Key name"
                  className="flex-1 min-w-0 h-10 rounded-xl border border-white/15 bg-black/20 px-3 text-[13px] outline-none focus:border-[#7630D7] focus:ring-2 focus:ring-[#7630D7]/25"
                />
                <Button className="btn-cv rounded-xl h-10 gap-1.5 max-sm:w-full" disabled={creating} onClick={() => void createKey()}>
                  <Plus size={14} /> {creating ? 'Creating…' : 'Create key'}
                </Button>
              </div>
              {keysError && <p role="alert" className="text-[12px] text-amber-300 mt-2">{keysError}</p>}
              {justCreated && (
                <div className="mt-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3.5">
                  <div className="text-[12.5px] font-semibold text-emerald-200">Copy your key now — it will not be shown again.</div>
                  <div className="mt-2 flex flex-col sm:flex-row gap-2 sm:items-center">
                    <code className="flex-1 min-w-0 rounded-lg bg-black/40 border border-white/10 px-3 py-2 text-[12px] font-mono break-all text-emerald-100">{justCreated}</code>
                    <CopyButton id="newkey" text={justCreated} label="Copy key" copied={copied} onCopy={copy} />
                  </div>
                </div>
              )}
              {keys && keys.length > 0 && (
                <ul className="mt-3 rounded-xl border border-white/10 divide-y divide-white/[0.07] overflow-hidden">
                  {keys.map((k) => (
                    <li key={k.id} className="flex items-center gap-3 px-3.5 py-2.5">
                      <KeyRound size={15} className="text-white/40 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium truncate">{k.name}</div>
                        <div className="text-[11.5px] text-white/45 truncate"><span className="font-mono">{k.prefix}…</span> · created {ago(k.createdAt)} · used {ago(k.lastUsedAt)}</div>
                      </div>
                      <button onClick={() => void revokeKey(k.id)} aria-label={`Revoke ${k.name}`} className="h-8 w-8 shrink-0 rounded-lg flex items-center justify-center text-white/50 hover:text-rose-300 hover:bg-rose-500/10 transition-colors">
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {keys && keys.length === 0 && !justCreated && <p className="text-[12px] text-white/40 mt-2.5">No keys yet.</p>}
            </>
          )}
        </Block>

        <Block>
          <StepHeader n={2} title="Add it to your AI app" hint="Your key is filled in below. If you created it earlier, paste it here." />
          <input
            type={reveal ? 'text' : 'password'} value={token} onChange={(e) => { setToken(e.target.value); setTest({ state: 'idle', message: '' }) }}
            placeholder="Your key (dsk_…)" autoComplete="off" spellCheck={false} aria-label="Key to use in the snippets"
            className="w-full h-10 mb-3 rounded-xl border border-white/15 bg-black/20 px-3 text-[13px] font-mono outline-none focus:border-[#7630D7] focus:ring-2 focus:ring-[#7630D7]/25"
          />
          <Segmented<ClientId> label="AI app" value={client} onChange={setClient} options={CLIENTS.map((c) => ({ id: c.id, label: c.label }))} className="mb-3" />
          <p className="text-[12px] text-white/50 mb-2.5 leading-snug">{clientMeta.note}</p>
          <div className="relative">
            <CodeBlock text={shownSnippet} className="pr-24" />
            <CopyButton id="snippet" text={realSnippet} copied={copied} onCopy={copy} className="absolute top-2.5 right-2.5" />
          </div>
          {!tok && <p className="text-[11.5px] text-amber-300/80 mt-2">Create or paste your key — <Code>YOUR_TOKEN</Code> is a placeholder.</p>}
        </Block>

        <Block>
          <StepHeader n={3} done={test.state === 'ok'} title="Test the connection" hint="Calls your server exactly like an AI app would, with the key above." />
          <div className="flex flex-wrap items-center gap-3">
            <Button className="btn-cv rounded-xl h-10 gap-1.5" disabled={!tok || test.state === 'running'} onClick={() => void runTest()}>
              <Plug size={14} /> {test.state === 'running' ? 'Testing…' : 'Run test'}
            </Button>
            {test.state === 'idle' && !tok && <span className="text-[12px] text-white/40">Create or paste your key first.</span>}
            {(test.state === 'ok' || test.state === 'fail') && (
              <span role="status" className={cn('text-[12.5px] font-medium leading-snug', test.state === 'ok' ? 'text-emerald-300' : 'text-amber-300')}>{test.message}</span>
            )}
          </div>
        </Block>
      </Card>

      <details className="group rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
        <summary className="cursor-pointer list-none flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-[13.5px] font-semibold [&::-webkit-details-marker]:hidden">
          <span>Server owner token <span className="font-normal text-white/45 text-[12px]">— advanced, for the site operator</span></span>
          <StatusPill tone={info?.ownerTokenConfigured ? 'good' : 'idle'}>{info?.ownerTokenConfigured ? 'Set' : 'Not set'}</StatusPill>
        </summary>
        <div className="border-t border-white/[0.07] px-4 sm:px-5 py-4 space-y-3">
          <p className="text-[12.5px] text-white/55 leading-snug">
            A single secret that gives full, unscoped access to every design on this server. Keep it for yourself — everyone else should use personal keys.
            Set it in your host as <Code>DESIGN_STUDIO_MCP_TOKEN</Code> and redeploy. It works in the snippets above exactly like a key.
          </p>
          <Button variant="outline" className="h-9 rounded-xl border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white gap-1.5"
            onClick={() => { setToken(randomToken()); setReveal(true); setTest({ state: 'idle', message: '' }) }}>
            <Sparkles size={14} /> Generate a random owner token
          </Button>
          <div className="flex items-center gap-2 text-[12px] text-white/45">
            <button className="underline hover:text-white" onClick={() => setReveal((r) => !r)}>{reveal ? <span className="inline-flex items-center gap-1"><EyeOff size={12} /> Hide</span> : <span className="inline-flex items-center gap-1"><Eye size={12} /> Show</span>} token in snippets</button>
          </div>
        </div>
      </details>

      {/* tools */}
      <Card
        title="Tools your AI can use"
        description="Every action an agent can perform. Pulled live from your server."
        action={info && <span className="text-[12px] text-white/45 tabular-nums">{visibleTools.length} of {info.tools.length}</span>}
      >
        <Block className="space-y-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tools" aria-label="Search tools"
              className="w-full h-9 rounded-xl border border-white/12 bg-black/20 pl-9 pr-3 text-[13px] outline-none focus:border-[#7630D7]"
            />
          </div>
          <Segmented<string> label="Tool category" value={category} onChange={setCategory} options={categories.map((c) => ({ id: c, label: c }))} />
        </Block>
        {info ? (
          visibleTools.length ? (
            <ul className="sm:max-h-80 sm:overflow-y-auto cv-scroll-dark divide-y divide-white/[0.06]">
              {visibleTools.map((t) => (
                <li key={t.name} className="px-4 sm:px-5 py-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="text-[12.5px] font-mono text-[#02C0CC]">{t.name}</code>
                    <span className="text-[10px] uppercase tracking-wider text-white/35 font-semibold">{t.category}</span>
                  </div>
                  <div className="text-[12px] text-white/50 leading-snug mt-0.5">{t.description}</div>
                </li>
              ))}
            </ul>
          ) : <Block className="text-[12.5px] text-white/45">No tools match “{query}”.</Block>
        ) : <Block className="text-[12.5px] text-white/45">{infoError ? 'Tool list unavailable — the server did not respond.' : 'Loading…'}</Block>}
      </Card>

      {/* limits & access */}
      <Card title="Limits & access" description="Sized so normal use never notices them, while a runaway script or abuse gets stopped.">
        <Row title="Requests per key" hint={<>Each personal key gets its own budget, so heavy users never slow anyone else. Operator setting: <Code>DESIGN_STUDIO_MCP_KEY_RATE</Code>.</>}>
          <span className="text-[13px] font-semibold tabular-nums">{info ? perMin(info.limits.perKeyPerMinute) : '—'}</span>
        </Row>
        <Row title="Heavy tools" hint={<>AI generation, image generation, vision and export cost real compute, so they have a smaller budget. <Code>DESIGN_STUDIO_MCP_HEAVY_RATE</Code>.</>}>
          <span className="text-[13px] font-semibold tabular-nums">{info ? perMin(info.limits.heavyPerMinute) : '—'}</span>
        </Row>
        <Row title="Keys per account" hint="Revoke old keys to make room.">
          <span className="text-[13px] font-semibold tabular-nums">{info ? (info.limits.maxKeysPerUser === 0 ? 'Unlimited' : info.limits.maxKeysPerUser) : '—'}</span>
        </Row>
        <Row title="Wrong-key protection" hint="Repeated bad keys from one address are blocked for a minute, so keys can't be guessed.">
          <span className="text-[13px] font-semibold tabular-nums">{info ? `${info.limits.failedAuthPerMinute} / min` : '—'}</span>
        </Row>
        <Row title="Your data" hint="A personal key can only list, read, edit, comment on and export the designs of the account that created it.">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-emerald-300"><Check size={13} /> Per account</span>
        </Row>
        <Row title="Browser apps (CORS)" hint={<>Only needed when a web app calls the server directly. Operator setting: <Code>DESIGN_STUDIO_ALLOWED_ORIGINS</Code>.</>}>
          {info && info.allowedOrigins.length ? (
            <div className="flex flex-wrap gap-1.5 sm:justify-end">
              {info.allowedOrigins.map((o) => <Code key={o}>{o.replace(/^https?:\/\//, '')}</Code>)}
            </div>
          ) : <span className="text-[12.5px] text-white/45">None allowed</span>}
        </Row>
      </Card>
    </div>
  )
}
