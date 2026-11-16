// ─────────────────────────────────────────────────────────────
// github-library — the private content libraries (sounds now;
// illustrations / characters / templates / backgrounds later).
//
// Each library is a PRIVATE GitHub repo holding `manifest.json`
// (the searchable catalogue) and `files/<category>/<id>.<ext>`.
// The browser never talks to GitHub: the two API routes under
// /api/library/[kind]/ fetch from GitHub with a read-only token
// (env GITHUB_LIB_TOKEN, server-side only) and stream the bytes
// back, cached. This module holds the PURE parts (kind whitelist,
// path validation, manifest sanitising) so they can be unit
// tested without Next or the network.
// ─────────────────────────────────────────────────────────────

export type LibraryKind = 'sounds'

/** kind → repository name (the owner comes from GITHUB_LIB_OWNER) */
export const LIBRARY_REPOS: Record<LibraryKind, string> = {
  sounds: 'ds-lib-sounds',
}

/** file extensions each kind may serve (anything else is refused) */
const KIND_EXTENSIONS: Record<LibraryKind, readonly string[]> = {
  sounds: ['mp3', 'wav', 'ogg', 'm4a'],
}

export const DEFAULT_LIBRARY_OWNER = 'Abdullah1fr'

export function isLibraryKind(value: unknown): value is LibraryKind {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LIBRARY_REPOS, value)
}

/**
 * Only `files/<category>/<name>.<ext>` with lowercase letters, digits,
 * dot, dash and underscore — no `..`, no leading slash, no query. The
 * extension must belong to the kind. This is the ONLY thing standing
 * between a request parameter and the GitHub contents URL.
 */
export function isSafeLibraryPath(kind: LibraryKind, path: unknown): path is string {
  if (typeof path !== 'string' || path.length > 220) return false
  if (path.includes('..')) return false
  const m = /^files\/([a-z0-9-]{1,40})\/([a-z0-9._-]{1,120})\.([a-z0-9]{2,5})$/.exec(path)
  if (!m) return false
  return KIND_EXTENSIONS[kind].includes(m[3])
}

export function contentTypeFor(path: string): string {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase()
  switch (ext) {
    case 'mp3':
      return 'audio/mpeg'
    case 'wav':
      return 'audio/wav'
    case 'ogg':
      return 'audio/ogg'
    case 'm4a':
      return 'audio/mp4'
    default:
      return 'application/octet-stream'
  }
}

/** GitHub "contents" API URL for a path inside a repo. */
export function githubContentsUrl(owner: string, repo: string, path: string): string {
  const safe = path.split('/').map(encodeURIComponent).join('/')
  return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${safe}`
}

// ── manifest ─────────────────────────────────────────────────

export interface LibraryEntry {
  id: string
  name: string
  category: string
  file: string
  seconds: number
  bytes: number
  license: string
  pack: string
  author: string
  url: string
}

export interface LibraryManifest {
  library: string
  updated: string
  items: LibraryEntry[]
}

const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

/**
 * Turn whatever the repo's manifest.json contains into a clean,
 * bounded catalogue. Entries with a missing id/name or an unsafe
 * file path are dropped (never trusted, never served).
 */
export function parseManifest(kind: LibraryKind, raw: unknown): LibraryManifest {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const list = Array.isArray(obj.items) ? obj.items : []
  const seen = new Set<string>()
  const items: LibraryEntry[] = []
  for (const r of list) {
    if (!r || typeof r !== 'object') continue
    const e = r as Record<string, unknown>
    const id = str(e.id, 120)
    const name = str(e.name, 120)
    const file = e.file
    if (!id || !name || !isSafeLibraryPath(kind, file) || seen.has(id)) continue
    seen.add(id)
    items.push({
      id,
      name,
      category: str(e.category, 40) || 'misc',
      file,
      seconds: num(e.seconds),
      bytes: num(e.bytes),
      license: str(e.license, 40) || 'unverified',
      pack: str(e.pack, 120),
      author: str(e.author, 120),
      url: /^https?:\/\//.test(str(e.url, 300)) ? str(e.url, 300) : '',
    })
    if (items.length >= 20000) break
  }
  return { library: kind, updated: str(obj.updated, 20), items }
}

// ── GitHub fetch ─────────────────────────────────────────────

export interface GithubFetchOptions {
  owner: string
  repo: string
  path: string
  token: string
  fetchImpl?: typeof fetch
}

/**
 * Fetch one file's raw bytes from a (private) repo through the
 * contents API. Returns GitHub's Response untouched so the caller
 * maps status codes (404 → not found, others → 502) without ever
 * forwarding GitHub's error bodies to the browser.
 */
export function fetchFromGithub(opts: GithubFetchOptions): Promise<Response> {
  const f = opts.fetchImpl ?? fetch
  return f(githubContentsUrl(opts.owner, opts.repo, opts.path), {
    headers: {
      Accept: 'application/vnd.github.raw+json',
      Authorization: `Bearer ${opts.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'design-studio-library',
    },
    cache: 'no-store',
  })
}
